// 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
// Gate 2b: pemeriksaan sink statis (Requirements 5.1-5.5, 5.8).
// Hanya membaca AST (scan() + guard matcher); kode learner TIDAK PERNAH dieksekusi
// (tanpa eval / new Function / vm), sesuai Zero Server RCE Rule.

import { parse } from "@/lib/scanner/parse";
import type { CurseFinding, MissionFixture, ParseWarning, ScanResult } from "./types";

/** Hasil pemeriksaan AST sink. Field detail hanya terisi pada kegagalan yang relevan. */
export interface AstSinkCheckResult {
  passed: boolean;
  /** "ok" | "ast-parse-warning" | "ast-sink-finding" | "ast-guard-missing". */
  reason: string;
  /** Non-null hanya bila scan() melaporkan warning (message, line, column). */
  astWarning: ParseWarning | null;
  /** Temuan yang curse-nya sama dengan fixture.curse (Requirement 5.3). */
  finding?: { cwe: string; lineNumbers: number[] };
  /** Guard yang diminta fixture tetapi tidak ditemukan di AST (Requirement 5.5). */
  missingGuard?: string;
}

type AnyNode = { type: string; [key: string]: unknown };

const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const COMPARE_OPS = new Set(["===", "!==", "==", "!="]);
const SKIP_KEYS = new Set(["loc", "start", "end", "range", "extra", "leadingComments", "trailingComments", "innerComments"]);

function isNode(value: unknown): value is AnyNode {
  return typeof value === "object" && value !== null && typeof (value as AnyNode).type === "string";
}

/**
 * 🟢 [PLUMBING] Walk generik atas AST Babel; berhenti begitu predicate cocok.
 * Dipakai alih-alih regex agar spasi/komentar/nama variabel tidak bisa menipu pemeriksaan.
 */
function someNode(root: unknown, predicate: (node: AnyNode) => boolean): boolean {
  const stack: unknown[] = [root];
  while (stack.length > 0) {
    const current = stack.pop();
    if (Array.isArray(current)) {
      for (const item of current) stack.push(item);
      continue;
    }
    if (!isNode(current)) continue;
    if (predicate(current)) return true;
    for (const key of Object.keys(current)) {
      if (SKIP_KEYS.has(key)) continue;
      stack.push(current[key]);
    }
  }
  return false;
}

/** Nama properti dari MemberExpression (`a.b`, `a["b"]`), atau null. */
function memberPropertyName(member: AnyNode): string | null {
  const prop = member.property;
  if (!isNode(prop)) return null;
  if (!member.computed && prop.type === "Identifier") return prop.name as string;
  if (prop.type === "StringLiteral") return prop.value as string;
  return null;
}

function isMember(node: unknown): node is AnyNode {
  return isNode(node) && (node.type === "MemberExpression" || node.type === "OptionalMemberExpression");
}

function isCall(node: AnyNode): boolean {
  return node.type === "CallExpression" || node.type === "OptionalCallExpression";
}

/** Callee `Obj.method(...)`, termasuk `Obj.method.call(...)` / `.apply(...)`. */
function isMemberCall(node: AnyNode, objectName: string | null, method: string): boolean {
  if (!isCall(node) || !isMember(node.callee)) return false;
  const callee = node.callee;
  const matches = (member: AnyNode): boolean => {
    if (memberPropertyName(member) !== method) return false;
    if (objectName === null) return true;
    return isNode(member.object) && member.object.type === "Identifier" && member.object.name === objectName;
  };
  if (matches(callee)) return true;
  // hasOwnProperty.call(obj, key): callee = X.hasOwnProperty.call
  const inner = callee.object;
  const via = memberPropertyName(callee);
  return (via === "call" || via === "apply") && isMember(inner) && matches(inner);
}

function isDangerousKeyLiteral(node: unknown): boolean {
  return isNode(node) && node.type === "StringLiteral" && DANGEROUS_KEYS.has(node.value as string);
}

/** Blocklist kunci: perbandingan dengan __proto__/constructor/prototype, atau koleksi/pemanggilan yang memuatnya. */
function isKeyBlocklist(node: AnyNode): boolean {
  if (node.type === "BinaryExpression" && COMPARE_OPS.has(node.operator as string)) {
    return isDangerousKeyLiteral(node.left) || isDangerousKeyLiteral(node.right);
  }
  if (node.type === "SwitchCase") return isDangerousKeyLiteral(node.test);
  if (node.type === "ArrayExpression") {
    return (node.elements as unknown[]).some(isDangerousKeyLiteral);
  }
  if (isCall(node) && isMember(node.callee)) {
    const name = memberPropertyName(node.callee);
    if (name === "includes" || name === "has" || name === "indexOf") {
      return (node.arguments as unknown[]).some(isDangerousKeyLiteral);
    }
  }
  return false;
}

/** Normalisasi label guard: ".text()" -> "text", "Object.hasOwn" tetap, spasi dibuang. */
function normalizeGuard(guard: string): string {
  return guard.trim().replace(/\(\s*\)\s*$/, "").replace(/^\./, "");
}

/**
 * 🟡 Guard matcher berbasis AST (bukan regex atas teks sumber).
 * Dikenali: Object.hasOwn, hasOwnProperty, blocklist kunci, .text(), JSON.parse;
 * guard bertitik lain (mis. "Number.isInteger") dicocokkan sebagai pemanggilan member generik.
 */
export function hasGuard(ast: unknown, guard: string): boolean {
  const name = normalizeGuard(guard);
  const lower = name.toLowerCase();

  if (lower === "object.hasown") return someNode(ast, (n) => isMemberCall(n, "Object", "hasOwn"));
  if (lower === "hasownproperty") return someNode(ast, (n) => isMemberCall(n, null, "hasOwnProperty"));
  if (["blocklist", "keyblocklist", "key blocklist", "key-blocklist"].includes(lower)) {
    return someNode(ast, isKeyBlocklist);
  }
  if (lower === "text") return someNode(ast, (n) => isMemberCall(n, null, "text"));
  if (lower === "json.parse") return someNode(ast, (n) => isMemberCall(n, "JSON", "parse"));

  const dot = name.lastIndexOf(".");
  if (dot > 0) return someNode(ast, (n) => isMemberCall(n, name.slice(0, dot), name.slice(dot + 1)));
  return someNode(ast, (n) => isMemberCall(n, null, name));
}

/** Nomor baris (unik, terurut) dari node pada jalur temuan, lewat graph hasil scan(). */
function pathLineNumbers(finding: CurseFinding, scanResult: ScanResult): number[] {
  const lineById = new Map(scanResult.graph.nodes.map((n) => [n.id, n.lineNumber]));
  const lines = finding.pathNodeIds
    .map((id) => lineById.get(id))
    .filter((line): line is number => typeof line === "number");
  return [...new Set(lines)].sort((a, b) => a - b);
}

/**
 * Pemeriksaan AST sink untuk Gate 2b.
 * Alur: panggil scan() tepat sekali -> gagal bila ada warning -> gagal bila ada temuan
 * dengan curse misi -> gagal bila requiredGuard tidak ada secara struktural di AST.
 *
 * 🔴 [CRITICAL - SECURITY & SANDBOX] Murni statis: learnerCode hanya di-parse, tidak dieksekusi.
 */
export function checkAstSink(
  fixture: MissionFixture,
  learnerCode: string,
  scan: (sourceCode: string) => ScanResult,
): AstSinkCheckResult {
  const result = scan(learnerCode);

  if (result.warning !== null) {
    const { message, line, column } = result.warning;
    return { passed: false, reason: "ast-parse-warning", astWarning: { message, line, column } };
  }

  const match = result.findings.find((f) => f.curse === fixture.curse);
  if (match) {
    return {
      passed: false,
      reason: "ast-sink-finding",
      astWarning: null,
      finding: { cwe: match.cwe, lineNumbers: pathLineNumbers(match, result) },
    };
  }

  if (fixture.requiredGuard) {
    const parsed = parse(learnerCode);
    if (!parsed.ok || !hasGuard(parsed.ast, fixture.requiredGuard)) {
      return { passed: false, reason: "ast-guard-missing", astWarning: null, missingGuard: fixture.requiredGuard };
    }
  }

  return { passed: true, reason: "ok", astWarning: null };
}
