import traverseModule, { type Binding, type NodePath } from "@babel/traverse";
import type { BabelNode, DefUseGraph, DefUseNode, NodeOf, SinkCall, SinkType } from "./internal";
import type { ParsedFile } from "./parse";

// 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
// Satu pass @babel/traverse membangun graf def-use: deklarasi/assignment menjadi node,
// referensi variabel menjadi edge ke deklarasinya. Sink berbahaya (dan pasangan amannya)
// dicatat agar rule bisa menelusuri jalur source -> sink. Hanya membaca AST, tidak pernah mengeksekusi.

// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Interop default-export @babel/traverse: ESM native (Vitest/Next 16) memberi fungsi langsung,
// tetapi bundler/CJS interop bisa membungkusnya sebagai `{ default: fn }`. Tanpa unwrap, traverse()
// akan melempar "not a function" dan scan() diam-diam jatuh ke "Internal analysis error".
type TraverseFn = typeof traverseModule;
const traverse: TraverseFn =
  typeof traverseModule === "function" ? traverseModule : (traverseModule as unknown as { default: TraverseFn }).default;

const SKIP_KEYS = new Set(["loc", "start", "end", "range", "extra", "leadingComments", "trailingComments", "innerComments"]);
const QUERY_METHODS = new Set(["query", "execute", "exec", "run", "all", "get", "prepare", "raw", "any", "one", "many", "none"]);
const SQL_KEYWORD = /\b(select|insert|update|delete)\b/i;
const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const LABEL_MAX = 72;

function lineOf(node: BabelNode): number {
  const line = node.loc?.start.line;
  return typeof line === "number" && line >= 1 ? line : 1;
}

/** Depth-first search over a node's children, without needing a NodePath. */
function someNode(node: BabelNode, predicate: (n: BabelNode) => boolean): boolean {
  if (predicate(node)) return true;
  for (const [key, value] of Object.entries(node)) {
    if (SKIP_KEYS.has(key) || value === null || typeof value !== "object") continue;
    const children: unknown[] = Array.isArray(value) ? value : [value];
    for (const child of children) {
      if (child && typeof child === "object" && typeof (child as { type?: unknown }).type === "string") {
        if (someNode(child as BabelNode, predicate)) return true;
      }
    }
  }
  return false;
}

/** `window.location.hash` becomes ["window", "location", "hash"]. Unknown parts are "*". */
function memberChain(node: BabelNode): string[] {
  const out: string[] = [];
  let current: BabelNode = node;
  while (current.type === "MemberExpression" || current.type === "OptionalMemberExpression") {
    const prop = current.property;
    if (!current.computed && prop.type === "Identifier") out.unshift(prop.name);
    else if (prop.type === "StringLiteral") out.unshift(prop.value);
    else out.unshift("*");
    current = current.object;
  }
  out.unshift(current.type === "Identifier" ? current.name : "*");
  return out;
}

function calleeChain(node: BabelNode): string[] {
  if (node.type === "Identifier") return [node.name];
  if (node.type === "MemberExpression" || node.type === "OptionalMemberExpression") return memberChain(node);
  return ["*"];
}

function isLiteralExpr(node: BabelNode | null | undefined): boolean {
  if (!node) return false;
  switch (node.type) {
    case "StringLiteral":
    case "NumericLiteral":
    case "BooleanLiteral":
    case "NullLiteral":
    case "BigIntLiteral":
      return true;
    case "TemplateLiteral":
      return node.expressions.length === 0;
    case "UnaryExpression":
      return (node.operator === "-" || node.operator === "+") && isLiteralExpr(node.argument);
    default:
      return false;
  }
}

/** Text of the static string parts of a SQL-like expression. */
function staticText(node: BabelNode): string {
  if (node.type === "StringLiteral") return node.value;
  if (node.type === "TemplateLiteral") return node.quasis.map((q) => q.value.cooked ?? q.value.raw).join(" ");
  if (node.type === "BinaryExpression" && node.operator === "+") {
    return `${staticText(node.left)} ${staticText(node.right)}`;
  }
  return "";
}

/** True when the string is built from at least one non-literal piece. */
function isDynamicBuild(node: BabelNode): boolean {
  if (node.type === "TemplateLiteral") return node.expressions.length > 0;
  if (node.type === "BinaryExpression" && node.operator === "+") {
    return isDynamicBuild(node.left) || isDynamicBuild(node.right) || !isStringPiece(node.left) || !isStringPiece(node.right);
  }
  return false;
}

function isStringPiece(node: BabelNode): boolean {
  if (node.type === "BinaryExpression" && node.operator === "+") return true;
  return isLiteralExpr(node);
}

/**
 * Build the def-use graph for one parsed file in a single @babel/traverse pass.
 *
 * Alur: deklarasi/assignment -> node, referensi/argumen call -> edge ke deklarasi,
 * lalu sink html/eval/sql/merge-assign dicatat di `sinkCalls`. Literal ditandai `isLiteral`.
 * Id deterministik (`n<counter>` mengikuti urutan traversal AST), tanpa Math.random/Date.now,
 * `lineNumber` 1-indexed dari `node.loc.start.line`. Hanya membaca AST, tidak pernah mengeksekusi kode.
 */
export function trace(ast: ParsedFile, sourceCode: string): DefUseGraph {
  const nodes = new Map<string, DefUseNode>();
  const edges: DefUseGraph["edges"] = [];
  const edgeKeys = new Set<string>();
  const sinkCalls: SinkCall[] = [];
  const bindingIds = new Map<BabelNode, string>();
  let counter = 0;

  function snippet(node: BabelNode, end?: number | null): string {
    const start = node.start ?? 0;
    const text = sourceCode.slice(start, end ?? node.end ?? start).replace(/\s+/g, " ").trim();
    return text.length > LABEL_MAX ? `${text.slice(0, LABEL_MAX - 3)}...` : text;
  }

  function addNode(fields: Omit<DefUseNode, "id">): DefUseNode {
    const node: DefUseNode = { id: `n${counter++}`, ...fields };
    nodes.set(node.id, node);
    return node;
  }

  function addEdge(fromId: string, toId: string): void {
    const key = `${fromId}->${toId}`;
    if (fromId === toId || edgeKeys.has(key)) return;
    edgeKeys.add(key);
    edges.push({ fromId, toId });
  }

  /** No local declaration shadows `name`. (scope.hasBinding counts built-ins like eval as bound.) */
  function isGlobal(path: NodePath, name: string): boolean {
    return path.scope.getBinding(name) === undefined;
  }

  /** Attacker-controlled input: location.*, document.URL, window.name, req.query and similar. */
  function isUntrustedMember(path: NodePath): boolean {
    const [root, prop] = memberChain(path.node);
    if (root === "location") return isGlobal(path, "location");
    if (["window", "document", "self", "globalThis"].includes(root) && isGlobal(path, root)) {
      if (prop === "location") return true;
      if (root === "document" && ["URL", "documentURI", "referrer", "baseURI"].includes(prop)) return true;
      if (root === "window" && prop === "name") return true;
    }
    return (root === "req" || root === "request") && ["query", "params", "body"].includes(prop);
  }

  function firstUntrustedMember(path: NodePath): NodePath | null {
    if ((path.isMemberExpression() || path.isOptionalMemberExpression()) && isUntrustedMember(path)) return path;
    let found: NodePath | null = null;
    path.traverse({
      Function(p) {
        p.skip();
      },
      "MemberExpression|OptionalMemberExpression"(p: NodePath) {
        if (!found && isUntrustedMember(p)) {
          found = p;
          p.stop();
        }
      },
    });
    return found;
  }

  function bindingLabel(binding: Binding): string {
    const name = binding.identifier.name;
    if (binding.kind === "param") return `param ${name}`;
    if (binding.path.isVariableDeclarator()) return `${binding.kind} ${snippet(binding.path.node)}`;
    return name;
  }

  function nodeForBinding(binding: Binding): DefUseNode {
    const existing = bindingIds.get(binding.identifier);
    if (existing) return nodes.get(existing)!;
    const declarator = binding.path.isVariableDeclarator() ? binding.path : null;
    const init = declarator?.get("init");
    const hasInit = !!init && !Array.isArray(init) && !!init.node;
    const node = addNode({
      babelNode: binding.identifier,
      lineNumber: lineOf(binding.identifier),
      label: bindingLabel(binding),
      role: "binding",
      isLiteral: binding.constant && hasInit && isLiteralExpr(init.node),
      untrustedInput: hasInit ? firstUntrustedMember(init as NodePath) !== null : false,
    });
    bindingIds.set(binding.identifier, node.id);
    return node;
  }

  function isReference(p: NodePath<NodeOf<"Identifier">>): boolean {
    if (!p.isReferenced()) return false;
    const parent = p.parentPath;
    // A called function's name is not data flowing into the result.
    if (parent && (parent.isCallExpression() || parent.isNewExpression()) && p.key === "callee") return false;
    return true;
  }

  /** Def-use node ids for the variables an expression reads, in source order. */
  function refsOf(path: NodePath): string[] {
    const ids: string[] = [];
    const visit = (p: NodePath<NodeOf<"Identifier">>) => {
      if (!isReference(p)) return;
      const binding = p.scope.getBinding(p.node.name);
      if (!binding) return;
      const id = nodeForBinding(binding).id;
      if (!ids.includes(id)) ids.push(id);
    };
    if (path.isIdentifier()) visit(path);
    path.traverse({
      Function(p) {
        p.skip();
      },
      Identifier(p) {
        visit(p);
      },
    });
    return ids;
  }

  /** Inputs reaching a sink argument, adding inline nodes for values with no variable behind them. */
  function inputsFor(path: NodePath, inlineNonLiteral: boolean): string[] {
    const ids = refsOf(path);
    const untrusted = firstUntrustedMember(path);
    if (untrusted) {
      const inline = addNode({
        babelNode: untrusted.node,
        lineNumber: lineOf(untrusted.node),
        label: snippet(untrusted.node),
        role: "inline-source",
        isLiteral: false,
        untrustedInput: true,
      });
      ids.unshift(inline.id);
    }
    if (ids.length === 0 && inlineNonLiteral && !isLiteralExpr(path.node)) {
      const inline = addNode({
        babelNode: path.node,
        lineNumber: lineOf(path.node),
        label: snippet(path.node),
        role: "inline-source",
        isLiteral: false,
        untrustedInput: false,
      });
      ids.push(inline.id);
    }
    return ids;
  }

  function addSink(at: BabelNode, sinkType: SinkType, inputIds: string[], guarded?: boolean): void {
    if (inputIds.length === 0) return;
    const sink = addNode({
      babelNode: at,
      lineNumber: lineOf(at),
      label: snippet(at),
      role: "sink",
      isLiteral: false,
      untrustedInput: false,
    });
    for (const id of inputIds) addEdge(id, sink.id);
    sinkCalls.push({ nodeId: sink.id, sinkType, inputIds, ...(guarded === undefined ? {} : { guarded }) });
  }

  function argAt(path: NodePath<NodeOf<"CallExpression"> | NodeOf<"NewExpression">>, index: number): NodePath | null {
    const arg = path.get("arguments")[index];
    if (!arg || arg.isSpreadElement() || arg.isArgumentPlaceholder?.()) return null;
    return arg as NodePath;
  }

  function handleSql(path: NodePath<NodeOf<"CallExpression">>): void {
    const arg0 = argAt(path, 0);
    if (!arg0) return;
    let built: BabelNode = arg0.node;
    if (arg0.isIdentifier()) {
      const binding = arg0.scope.getBinding(arg0.node.name);
      const init = binding?.path.isVariableDeclarator() ? binding.path.node.init : null;
      if (init) built = init;
    }
    if (!SQL_KEYWORD.test(staticText(built))) return;
    if (isDynamicBuild(built)) {
      addSink(path.node, "sql", inputsFor(arg0, false));
      return;
    }
    const params = argAt(path, 1);
    if (params) addSink(path.node, "sql-param", refsOf(params));
  }

  function handleCall(path: NodePath<NodeOf<"CallExpression">>): void {
    const callee = path.node.callee;
    const chain = calleeChain(callee);
    const method = chain.length > 1 ? chain[chain.length - 1] : null;
    const isMember = callee.type === "MemberExpression" || callee.type === "OptionalMemberExpression";

    // Tuyul (CWE-79): HTML-parsing sinks, and their text-only safe counterparts.
    if (isMember && method === "html") {
      const arg = argAt(path, 0);
      if (arg) addSink(path.node, "html", inputsFor(arg, false));
      return;
    }
    if (isMember && method === "text") {
      const arg = argAt(path, 0);
      if (arg) addSink(path.node, "text", inputsFor(arg, false));
      return;
    }
    if (isMember && method === "insertAdjacentHTML") {
      const arg = argAt(path, 1);
      if (arg) addSink(path.node, "html", inputsFor(arg, false));
      return;
    }
    if (chain[0] === "document" && (method === "write" || method === "writeln") && isGlobal(path, "document")) {
      const ids = path.get("arguments").flatMap((a) => inputsFor(a as NodePath, false));
      addSink(path.node, "html", ids);
      return;
    }

    // Santet (CWE-95): dynamic code execution, and JSON.parse as the data-only alternative.
    const isEval =
      (callee.type === "Identifier" && callee.name === "eval" && isGlobal(path, "eval")) ||
      (chain.length === 2 && ["window", "globalThis", "self"].includes(chain[0]) && method === "eval");
    if (isEval) {
      const arg = argAt(path, 0);
      if (arg && !isLiteralExpr(arg.node)) addSink(path.node, "eval", inputsFor(arg, true));
      return;
    }
    if (callee.type === "Identifier" && callee.name === "Function" && isGlobal(path, "Function")) {
      handleFunctionConstructor(path);
      return;
    }
    if (chain.length === 2 && chain[0] === "JSON" && method === "parse" && isGlobal(path, "JSON")) {
      const arg = argAt(path, 0);
      if (arg && !isLiteralExpr(arg.node)) addSink(path.node, "safe-parse", inputsFor(arg, true));
      return;
    }

    // Banaspati (CWE-89): SQL text handed to a query-like call.
    if ((isMember && method && QUERY_METHODS.has(method)) || (callee.type === "Identifier" && callee.name === "query")) {
      handleSql(path);
    }
  }

  function handleFunctionConstructor(path: NodePath<NodeOf<"CallExpression"> | NodeOf<"NewExpression">>): void {
    const args = path.get("arguments") as NodePath[];
    if (args.length === 0 || args.every((a) => isLiteralExpr(a.node))) return;
    const ids = args.filter((a) => !isLiteralExpr(a.node)).flatMap((a) => inputsFor(a, true));
    addSink(path.node, "eval", ids);
  }

  function loopKeyName(left: BabelNode): string | null {
    if (left.type === "Identifier") return left.name;
    if (left.type === "VariableDeclaration" && left.declarations.length === 1) {
      const id = left.declarations[0].id;
      if (id.type === "Identifier") return id.name;
    }
    return null;
  }

  function functionName(fn: NodePath): string | null {
    const node = fn.node;
    if ((node.type === "FunctionDeclaration" || node.type === "FunctionExpression") && node.id) return node.id.name;
    const parent = fn.parentPath;
    if (parent?.isVariableDeclarator() && parent.node.id.type === "Identifier") return parent.node.id.name;
    return null;
  }

  function hasEarlyExit(stmt: BabelNode): boolean {
    const exits = ["ContinueStatement", "ReturnStatement", "ThrowStatement", "BreakStatement"];
    if (exits.includes(stmt.type)) return true;
    return stmt.type === "BlockStatement" && stmt.body.some((s) => exits.includes(s.type));
  }

  /**
   * A guard on the loop key: a comparison against __proto__ / constructor / prototype,
   * or an allowlist lookup (ALLOWED.includes(key), allowed.has(key)).
   * Object.hasOwn alone is not enough, because JSON.parse creates "__proto__" as an own key.
   */
  function isGuardTest(test: BabelNode, key: string, srcName: string): boolean {
    if (!someNode(test, (n) => n.type === "Identifier" && n.name === key)) return false;
    const blocklist = someNode(test, (n) => n.type === "StringLiteral" && DANGEROUS_KEYS.has(n.value));
    const allowlist = someNode(test, (n) => {
      if (n.type !== "CallExpression") return false;
      if (n.callee.type !== "MemberExpression" && n.callee.type !== "OptionalMemberExpression") return false;
      if (n.callee.property.type !== "Identifier") return false;
      const method = n.callee.property.name;
      if (!n.arguments.some((a) => a.type === "Identifier" && a.name === key)) return false;
      if (method === "includes" || method === "has") return true;
      // Object.hasOwn(ALLOWED, key) is an allowlist only when it does not probe the untrusted source itself.
      const first = n.arguments[0];
      return method === "hasOwn" && !(first?.type === "Identifier" && first.name === srcName);
    });
    return blocklist || allowlist;
  }

  // 🟡 Genderuwo (CWE-1321): recursive merge that copies source[key] into target[key].
  function handleMergeLoop(loop: NodePath, src: NodePath, key: string | null): void {
    if (!key || !src.isIdentifier()) return;
    const srcName = src.node.name;
    const binding = src.scope.getBinding(srcName);
    if (!binding || binding.kind !== "param") return;
    const fn = loop.getFunctionParent();
    const fnName = fn ? functionName(fn) : null;
    if (!fnName) return;

    let recursive = false;
    let sink: NodePath<NodeOf<"AssignmentExpression">> | null = null;
    const guards: NodePath<NodeOf<"IfStatement">>[] = [];
    const body = loop.get("body") as NodePath;
    if (body.isIfStatement()) guards.push(body);
    body.traverse({
      Function(p) {
        p.skip();
      },
      CallExpression(p) {
        if (p.node.callee.type === "Identifier" && p.node.callee.name === fnName) recursive = true;
      },
      IfStatement(p) {
        guards.push(p);
      },
      AssignmentExpression(p) {
        if (sink) return;
        const { left, right, operator } = p.node;
        const copiesKey =
          operator === "=" &&
          left.type === "MemberExpression" &&
          left.computed &&
          left.property.type === "Identifier" &&
          left.property.name === key &&
          right.type === "MemberExpression" &&
          right.computed &&
          right.object.type === "Identifier" &&
          right.object.name === srcName &&
          right.property.type === "Identifier" &&
          right.property.name === key;
        if (copiesKey) sink = p;
      },
    });
    const found = sink as NodePath<NodeOf<"AssignmentExpression">> | null;
    if (!recursive || !found) return;

    const sinkStart = found.node.start ?? 0;
    const guarded = guards.some((g) => {
      if (!isGuardTest(g.node.test, key, srcName)) return false;
      const wrapsSink = found.findParent((p) => p.node === g.node) !== null;
      const exitsBefore = (g.node.start ?? 0) < sinkStart && hasEarlyExit(g.node.consequent);
      return wrapsSink || exitsBefore;
    });

    const srcNode = nodeForBinding(binding);
    const loopNode = addNode({
      babelNode: loop.node,
      lineNumber: lineOf(loop.node),
      label: snippet(loop.node, body.node.start),
      role: "loop",
      isLiteral: false,
      untrustedInput: false,
    });
    addEdge(srcNode.id, loopNode.id);
    addSink(found.node, "merge-assign", [loopNode.id], guarded);
  }

  traverse(ast as Parameters<typeof traverse>[0], {
    VariableDeclarator(path) {
      const init = path.get("init");
      if (!init.node) return;
      const from = refsOf(init as NodePath);
      for (const name of Object.keys(path.getBindingIdentifiers())) {
        const binding = path.scope.getBinding(name);
        if (!binding) continue;
        const target = nodeForBinding(binding);
        for (const id of from) addEdge(id, target.id);
      }
    },
    AssignmentExpression(path) {
      const { left } = path.node;
      const right = path.get("right") as NodePath;
      if (left.type === "Identifier") {
        const binding = path.scope.getBinding(left.name);
        if (!binding) return;
        const target = nodeForBinding(binding);
        if (firstUntrustedMember(right)) target.untrustedInput = true;
        for (const id of refsOf(right)) addEdge(id, target.id);
        return;
      }
      if (left.type === "MemberExpression" && !left.computed && left.property.type === "Identifier") {
        const prop = left.property.name;
        if (prop === "innerHTML" || prop === "outerHTML") addSink(path.node, "html", inputsFor(right, false));
        else if (prop === "textContent" || prop === "innerText") addSink(path.node, "text", inputsFor(right, false));
      }
    },
    CallExpression(path) {
      handleCall(path);
    },
    NewExpression(path) {
      const callee = path.node.callee;
      if (callee.type === "Identifier" && callee.name === "Function" && isGlobal(path, "Function")) {
        handleFunctionConstructor(path);
      }
    },
    ForInStatement(path) {
      handleMergeLoop(path, path.get("right") as NodePath, loopKeyName(path.node.left));
    },
    ForOfStatement(path) {
      const right = path.node.right;
      if (right.type !== "CallExpression") return;
      const chain = calleeChain(right.callee);
      const keysCall =
        (chain[0] === "Object" && (chain[1] === "keys" || chain[1] === "getOwnPropertyNames")) ||
        (chain[0] === "Reflect" && chain[1] === "ownKeys");
      if (!keysCall) return;
      const src = (path.get("right") as NodePath<NodeOf<"CallExpression">>).get("arguments")[0];
      if (src) handleMergeLoop(path, src as NodePath, loopKeyName(path.node.left));
    },
  });

  return { nodes, edges, sinkCalls };
}

/**
 * Walk def-use edges backwards from `startIds` (breadth first) until `isTarget` matches.
 * Returns the path target -> ... -> start, or null when no target is reachable.
 */
export function findPathBack(
  graph: DefUseGraph,
  startIds: string[],
  isTarget: (node: DefUseNode, incoming: string[]) => boolean,
): string[] | null {
  const incoming = new Map<string, string[]>();
  for (const edge of graph.edges) {
    const list = incoming.get(edge.toId) ?? [];
    list.push(edge.fromId);
    incoming.set(edge.toId, list);
  }
  const seen = new Set<string>(startIds);
  const queue: string[][] = startIds.map((id) => [id]);
  while (queue.length > 0) {
    const path = queue.shift()!;
    const head = path[0];
    const node = graph.nodes.get(head);
    const from = incoming.get(head) ?? [];
    if (node && isTarget(node, from)) return path;
    for (const id of from) {
      if (seen.has(id)) continue;
      seen.add(id);
      queue.push([id, ...path]);
    }
  }
  return null;
}
