// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Unit test guard detection Gate 2b. Validates: Requirements 5.2, 5.3, 5.5

import { describe, expect, it } from "vitest";
import { parse } from "@/lib/scanner/parse";
import { checkAstSink, hasGuard } from "@/lib/ruwatan/astSinkCheck";
import type { MissionFixture, ScanResult } from "@/lib/ruwatan/types";

function guardIn(code: string, guard: string): boolean {
  const parsed = parse(code);
  if (!parsed.ok) throw new Error("fixture code must parse");
  return hasGuard(parsed.ast, guard);
}

const PAIRS: Array<{ guard: string; present: string; absent: string }> = [
  {
    guard: "Object.hasOwn",
    present: "if (Object.hasOwn(cfg, k)) { cfg[k] = v; }",
    absent: "if (k in cfg) { cfg[k] = v; }",
  },
  {
    guard: "hasOwnProperty",
    present: "if (Object.prototype.hasOwnProperty.call(cfg, k)) { cfg[k] = v; }",
    absent: "if (cfg[k]) { cfg[k] = v; }",
  },
  {
    guard: "blocklist",
    present: 'function f(k) { if (k === "__proto__" || k === "constructor") return; cfg[k] = v; }',
    absent: 'function f(k) { if (k === "name") return; cfg[k] = v; }',
  },
  {
    guard: ".text()",
    present: "$('#out').text(userInput);",
    absent: "$('#out').html(userInput);",
  },
  {
    guard: "JSON.parse",
    present: "const d = JSON.parse(raw);",
    absent: "const d = raw;",
  },
];

describe("hasGuard: present and absent per construct", () => {
  for (const { guard, present, absent } of PAIRS) {
    it(`${guard}: detected when present`, () => {
      expect(guardIn(present, guard)).toBe(true);
    });
    it(`${guard}: not detected when absent`, () => {
      expect(guardIn(absent, guard)).toBe(false);
    });
  }

  it("also matches obj.hasOwnProperty(k) directly", () => {
    expect(guardIn("if (o.hasOwnProperty(k)) {}", "hasOwnProperty")).toBe(true);
  });
});

describe("hasGuard: comments and strings do not count", () => {
  for (const { guard } of PAIRS) {
    it(`${guard}: ignored in a comment`, () => {
      const code = `// ${guard} 
/* ${guard}(x) Object.hasOwn(a,b) JSON.parse(x) .text(x) hasOwnProperty(k) "__proto__" */
const a = 1;`;
      expect(guardIn(code, guard)).toBe(false);
    });
  }

  it("ignored inside string literals", () => {
    const code = `const s = "Object.hasOwn(a,b) JSON.parse(x) $(e).text(v) o.hasOwnProperty(k)"; const t = \`JSON.parse(x)\`;`;
    for (const { guard } of PAIRS.filter((p) => p.guard !== "blocklist")) {
      expect(guardIn(code, guard)).toBe(false);
    }
  });

  it("a lone dangerous-key string (not a comparison) is not a blocklist", () => {
    expect(guardIn('const s = "__proto__";', "blocklist")).toBe(false);
  });
});

const fixture = (over: Partial<MissionFixture> = {}): MissionFixture => ({
  missionId: "m",
  cwe: "CWE-1321",
  curse: "tuyul",
  language: "javascript",
  originalSource: "",
  benignCases: [],
  exploitPayloads: [],
  referencePatch: "",
  ...over,
});

const clean: ScanResult = { graph: { nodes: [], edges: [] }, findings: [], warning: null };

describe("checkAstSink with mocked scan()", () => {
  it("fails with ast-parse-warning when scan reports a warning", () => {
    const warning = { message: "boom", line: 2, column: 3 };
    const r = checkAstSink(fixture(), "x", () => ({ ...clean, warning }));
    expect(r).toMatchObject({ passed: false, reason: "ast-parse-warning", astWarning: warning });
  });

  it("fails with ast-sink-finding and line numbers for a matching curse", () => {
    const scan = (): ScanResult => ({
      graph: {
        nodes: [
          { id: "a", kind: "source", status: "cursed", label: "s", lineNumber: 3 },
          { id: "b", kind: "sink", status: "cursed", label: "k", lineNumber: 1 },
        ],
        edges: [],
      },
      findings: [{ curse: "tuyul", cwe: "CWE-79", sourceNodeId: "a", sinkNodeId: "b", pathNodeIds: ["a", "b"] }],
      warning: null,
    });
    const r = checkAstSink(fixture(), "x", scan);
    expect(r).toMatchObject({ passed: false, reason: "ast-sink-finding", finding: { cwe: "CWE-79", lineNumbers: [1, 3] } });
  });

  it("ignores findings of a different curse", () => {
    const scan = (): ScanResult => ({
      ...clean,
      findings: [{ curse: "santet", cwe: "CWE-95", sourceNodeId: "a", sinkNodeId: "b", pathNodeIds: [] }],
    });
    expect(checkAstSink(fixture(), "x", scan).passed).toBe(true);
  });

  it("reports ast-guard-missing when requiredGuard is absent", () => {
    const r = checkAstSink(fixture({ requiredGuard: "Object.hasOwn" }), "const a = 1;", () => clean);
    expect(r).toMatchObject({ passed: false, reason: "ast-guard-missing", missingGuard: "Object.hasOwn" });
  });

  it("does not accept a guard that only appears in a comment", () => {
    const r = checkAstSink(fixture({ requiredGuard: "JSON.parse" }), "// JSON.parse(x)\nconst a = 1;", () => clean);
    expect(r.reason).toBe("ast-guard-missing");
  });

  it("passes when the guard is structurally present", () => {
    const r = checkAstSink(fixture({ requiredGuard: "Object.hasOwn" }), "if (Object.hasOwn(a, k)) {}", () => clean);
    expect(r).toEqual({ passed: true, reason: "ok", astWarning: null });
  });
});
