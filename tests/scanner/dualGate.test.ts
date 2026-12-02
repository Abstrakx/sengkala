// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Task 8.13: dual-gate untuk fixture patched per kutukan.
// Gate 1 (fungsional): patch masih ter-parse dan konstruksi fungsionalnya masih ada di AST.
// Gate 2 (exploit): scan() tanpa temuan cursed, dan AST membuktikan guard memang ada.
// Tidak ada eval / new Function / vm: semua asersi perilaku dilakukan lewat AST.

import { describe, expect, it } from "vitest";
import { parse as babelParse } from "@babel/parser";
import { scan } from "@/lib/scanner";
import type { CurseKind } from "@/lib/scanner";
import { parse } from "@/lib/scanner/parse";

type AnyNode = { type: string; [key: string]: unknown };

/** Kumpulkan semua node AST (DFS sederhana, tanpa traverse agar tidak ada state/scope). */
function collect(root: unknown): AnyNode[] {
  const out: AnyNode[] = [];
  const stack: unknown[] = [root];
  while (stack.length > 0) {
    const cur = stack.pop();
    if (Array.isArray(cur)) {
      stack.push(...cur);
    } else if (cur && typeof cur === "object") {
      const node = cur as AnyNode;
      if (typeof node.type === "string") out.push(node);
      for (const [key, value] of Object.entries(node)) {
        if (key === "loc" || key === "extra") continue;
        if (value && typeof value === "object") stack.push(value);
      }
    }
  }
  return out;
}

function astOf(code: string): AnyNode[] {
  const ast = babelParse(code, { sourceType: "module", plugins: ["typescript", "jsx"] });
  return collect(ast.program);
}

const isIdent = (n: unknown, name?: string): boolean => {
  const node = n as AnyNode | undefined;
  return node?.type === "Identifier" && (name === undefined || node.name === name);
};

/** Cari CallExpression yang callee-nya member `.prop` (opsional objek tertentu). */
function memberCalls(nodes: AnyNode[], prop: string, object?: string): AnyNode[] {
  return nodes.filter((n) => {
    if (n.type !== "CallExpression") return false;
    const callee = n.callee as AnyNode;
    return (
      callee.type === "MemberExpression" &&
      !callee.computed &&
      isIdent(callee.property, prop) &&
      (object === undefined || isIdent(callee.object, object))
    );
  });
}

function stringLiterals(nodes: AnyNode[]): string[] {
  return nodes.filter((n) => n.type === "StringLiteral").map((n) => n.value as string);
}

interface Fixture {
  curse: CurseKind;
  name: string;
  patched: string;
  /** Gate 1: konstruksi fungsional yang harus tetap ada. */
  functional: (nodes: AnyNode[]) => boolean;
  /** Gate 2: konstruksi guard yang harus ada. */
  guard: (nodes: AnyNode[]) => boolean;
  /** Konstruksi berbahaya yang harus sudah hilang. */
  forbidden: (nodes: AnyNode[]) => boolean;
}

const FIXTURES: Fixture[] = [
  // ---- Tuyul (CWE-79)
  {
    curse: "tuyul",
    name: "jQuery .text()",
    patched: `function renderUserBio() {
  const raw = window.location.hash.slice(1);
  if (!raw) return;
  const bio = decodeURIComponent(raw);
  $('#bio').text(bio);
}
`,
    functional: (n) => memberCalls(n, "text").some((c) => isIdent((c.arguments as AnyNode[])[0], "bio")),
    guard: (n) => memberCalls(n, "text").length === 1,
    forbidden: (n) => memberCalls(n, "html").length > 0,
  },
  {
    curse: "tuyul",
    name: "textContent assignment",
    patched: `function showQuery() {
  const q = location.search;
  document.getElementById('out').textContent = q;
}
`,
    functional: (n) =>
      n.some(
        (x) =>
          x.type === "AssignmentExpression" &&
          (x.left as AnyNode).type === "MemberExpression" &&
          isIdent(((x.left as AnyNode).property), "textContent") &&
          isIdent(x.right, "q"),
      ),
    guard: (n) =>
      n.some(
        (x) =>
          x.type === "AssignmentExpression" &&
          (x.left as AnyNode).type === "MemberExpression" &&
          isIdent((x.left as AnyNode).property, "textContent"),
      ),
    forbidden: (n) =>
      n.some(
        (x) =>
          x.type === "AssignmentExpression" &&
          (x.left as AnyNode).type === "MemberExpression" &&
          isIdent((x.left as AnyNode).property, "innerHTML"),
      ),
  },
  // ---- Santet (CWE-95)
  {
    curse: "santet",
    name: "JSON.parse replaces eval",
    patched: `function applyDiscount(formula) {
  const result = JSON.parse(formula);
  return Number(result);
}
`,
    functional: (n) =>
      n.some(
        (x) =>
          x.type === "VariableDeclarator" &&
          isIdent(x.id, "result") &&
          (x.init as AnyNode)?.type === "CallExpression",
      ) && n.some((x) => x.type === "ReturnStatement" && (x.argument as AnyNode)?.type === "CallExpression"),
    guard: (n) => memberCalls(n, "parse", "JSON").length === 1,
    forbidden: (n) =>
      n.some((x) => x.type === "CallExpression" && isIdent(x.callee, "eval")) ||
      n.some((x) => x.type === "NewExpression" && isIdent(x.callee, "Function")),
  },
  {
    curse: "santet",
    name: "JSON.parse of a payload string",
    patched: `function readConfig(payload) {
  const cfg = JSON.parse(payload);
  return cfg.theme;
}
`,
    functional: (n) => n.some((x) => x.type === "ReturnStatement" && (x.argument as AnyNode)?.type === "MemberExpression"),
    guard: (n) => memberCalls(n, "parse", "JSON").length === 1,
    forbidden: (n) => n.some((x) => x.type === "CallExpression" && isIdent(x.callee, "eval")),
  },
  // ---- Banaspati (CWE-89)
  {
    curse: "banaspati",
    name: "placeholder ? with params array",
    patched: `function login(db, username, password) {
  const sql = "SELECT * FROM users WHERE name = ? AND pass = ?";
  return db.query(sql, [username, password]);
}
`,
    functional: (n) => memberCalls(n, "query", "db").length === 1,
    guard: (n) =>
      memberCalls(n, "query", "db").every(
        (c) => (c.arguments as AnyNode[]).length === 2 && (c.arguments as AnyNode[])[1].type === "ArrayExpression",
      ) && stringLiterals(n).some((s) => s.includes("?")),
    forbidden: (n) =>
      n.some((x) => x.type === "BinaryExpression" && x.operator === "+") ||
      n.some((x) => x.type === "TemplateLiteral" && (x.expressions as unknown[]).length > 0),
  },
  {
    curse: "banaspati",
    name: "placeholder $1 with params array",
    patched: `function findPost(db, id) {
  return db.query("DELETE FROM posts WHERE id = $1", [id]);
}
`,
    functional: (n) => memberCalls(n, "query", "db").length === 1,
    guard: (n) =>
      memberCalls(n, "query", "db").every(
        (c) => (c.arguments as AnyNode[]).length === 2 && (c.arguments as AnyNode[])[1].type === "ArrayExpression",
      ) && stringLiterals(n).some((s) => s.includes("$1")),
    forbidden: (n) => n.some((x) => x.type === "TemplateLiteral" && (x.expressions as unknown[]).length > 0),
  },
  // ---- Genderuwo (CWE-1321)
  {
    curse: "genderuwo",
    name: "blocklist of __proto__, constructor, prototype",
    patched: `function merge(target, source) {
  for (const key in source) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
    if (typeof source[key] === "object" && source[key] !== null) {
      target[key] = target[key] || {};
      merge(target[key], source[key]);
    } else {
      target[key] = source[key];
    }
  }
  return target;
}
`,
    functional: (n) =>
      n.some(
        (x) =>
          x.type === "AssignmentExpression" &&
          (x.left as AnyNode).type === "MemberExpression" &&
          (x.left as AnyNode).computed === true &&
          (x.right as AnyNode).type === "MemberExpression",
      ) && n.some((x) => x.type === "CallExpression" && isIdent(x.callee, "merge")),
    guard: (n) => {
      const lits = stringLiterals(n);
      return (
        ["__proto__", "constructor", "prototype"].every((k) => lits.includes(k)) &&
        n.some((x) => x.type === "ContinueStatement")
      );
    },
    forbidden: () => false,
  },
  {
    curse: "genderuwo",
    name: "Object.hasOwn with allowlist",
    patched: `const ALLOWED = ['theme', 'lang'];
function merge(target, source) {
  for (const key in source) {
    if (!Object.hasOwn(source, key) || !ALLOWED.includes(key)) continue;
    target[key] = source[key];
  }
  return target;
}
`,
    functional: (n) =>
      n.some(
        (x) =>
          x.type === "AssignmentExpression" &&
          (x.left as AnyNode).type === "MemberExpression" &&
          (x.left as AnyNode).computed === true &&
          (x.right as AnyNode).type === "MemberExpression",
      ),
    guard: (n) =>
      memberCalls(n, "hasOwn", "Object").length === 1 &&
      memberCalls(n, "includes", "ALLOWED").length === 1 &&
      stringLiterals(n).includes("theme"),
    forbidden: () => false,
  },
];

describe("dual-gate: patched fixtures", () => {
  for (const fx of FIXTURES) {
    describe(`${fx.curse}: ${fx.name}`, () => {
      it("Gate 1: still parses and keeps its functional construct", () => {
        const outcome = parse(fx.patched);
        expect(outcome.ok).toBe(true);
        expect(fx.functional(astOf(fx.patched))).toBe(true);
      });

      it("Gate 2: zero cursed findings and the guard construct is present in the AST", () => {
        const result = scan(fx.patched);
        expect(result.warning).toBeNull();
        expect(result.findings).toEqual([]);
        expect(result.graph.nodes.filter((n) => n.status === "cursed")).toEqual([]);

        const nodes = astOf(fx.patched);
        expect(fx.guard(nodes)).toBe(true);
        expect(fx.forbidden(nodes)).toBe(false);
      });
    });
  }

  it("covers all four curses", () => {
    expect(new Set(FIXTURES.map((f) => f.curse))).toEqual(
      new Set<CurseKind>(["tuyul", "santet", "banaspati", "genderuwo"]),
    );
  });
});
