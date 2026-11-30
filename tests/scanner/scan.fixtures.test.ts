// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Task 8.10: fixture dan edge case scanner. Memakai fixture misi asli agar misi dan scanner tidak berselisih.

import { describe, expect, it } from "vitest";
import { scan } from "@/lib/scanner";
import type { CurseKind, RajahNode, ScanResult } from "@/lib/scanner";
import { MISSIONS } from "@/missions";

const EXPECTED: Record<CurseKind, { cwe: string; sourceLine: number; sinkLine: number }> = {
  tuyul: { cwe: "CWE-79", sourceLine: 3, sinkLine: 8 },
  santet: { cwe: "CWE-95", sourceLine: 2, sinkLine: 4 },
  banaspati: { cwe: "CWE-89", sourceLine: 2, sinkLine: 5 },
  genderuwo: { cwe: "CWE-1321", sourceLine: 2, sinkLine: 8 },
};

const EMPTY_GRAPH = { nodes: [], edges: [] };

function nodeById(result: ScanResult, id: string): RajahNode {
  const node = result.graph.nodes.find((n) => n.id === id);
  if (!node) throw new Error(`finding references missing node ${id}`);
  return node;
}

describe("scan() on curated mission fixtures", () => {
  for (const mission of MISSIONS) {
    const expected = EXPECTED[mission.id];

    describe(`${mission.id} (${expected.cwe})`, () => {
      it("mission sinkLine matches the scanner expectation", () => {
        expect(mission.sinkLine).toBe(expected.sinkLine);
      });

      it("vulnerable code returns a cursed path with exact source and sink lines", () => {
        const result = scan(mission.vulnerableCode);
        expect(result.warning).toBeNull();

        const finding = result.findings.find((f) => f.curse === mission.id);
        expect(finding, "expected a finding for this curse").toBeDefined();
        if (!finding) return;

        expect(finding.cwe).toBe(expected.cwe);
        expect(finding.pathNodeIds[0]).toBe(finding.sourceNodeId);
        expect(finding.pathNodeIds.at(-1)).toBe(finding.sinkNodeId);

        const source = nodeById(result, finding.sourceNodeId);
        const sink = nodeById(result, finding.sinkNodeId);
        expect(source.kind).toBe("source");
        expect(source.lineNumber).toBe(expected.sourceLine);
        expect(sink.kind).toBe("sink");
        expect(sink.lineNumber).toBe(expected.sinkLine);
        expect(sink.status).toBe("cursed");
        expect(sink.curse).toBe(mission.id);
        expect(sink.cwe).toBe(expected.cwe);

        for (const id of finding.pathNodeIds) {
          expect(nodeById(result, id).status).toBe("cursed");
        }
      });

      it("reference patch returns 0 cursed paths and a cleansed sink", () => {
        const result = scan(mission.referencePatch);
        expect(result.warning).toBeNull();
        expect(result.findings).toEqual([]);
        expect(result.graph.nodes.filter((n) => n.status === "cursed")).toEqual([]);
        expect(result.graph.edges.every((e) => e.status === "cleansed")).toBe(true);
        // A real fix leaves a protected path, which separates "fixed" from "deleted" (Property 9).
        expect(result.graph.nodes.some((n) => n.kind === "sink" && n.status === "cleansed")).toBe(true);
      });
    });
  }
});

describe("scan() edge cases", () => {
  it.each([
    ["empty string", ""],
    ["whitespace only", "   \n\t  \n"],
    ["comment only", "// just a note\n/* block */"],
  ])("%s returns an empty graph and no warning", (_label, code) => {
    expect(scan(code)).toEqual({ graph: EMPTY_GRAPH, findings: [], warning: null });
  });

  it("does not flag eval of a string literal", () => {
    const result = scan('const two = eval("1 + 1");');
    expect(result.findings.filter((f) => f.curse === "santet")).toEqual([]);
  });

  it("flags new Function with a dynamic body", () => {
    const result = scan("function run(body) {\n  return new Function(body)();\n}\n");
    expect(result.findings.some((f) => f.curse === "santet")).toBe(true);
  });

  it("flags innerHTML assignment from location.search", () => {
    const code = "const q = location.search;\ndocument.getElementById('out').innerHTML = q;\n";
    const result = scan(code);
    expect(result.findings.some((f) => f.curse === "tuyul")).toBe(true);
  });

  it("flags SQL built with a template literal", () => {
    const code = "function find(db, id) {\n  return db.query(`DELETE FROM posts WHERE id = ${id}`);\n}\n";
    const result = scan(code);
    expect(result.findings.some((f) => f.curse === "banaspati")).toBe(true);
  });

  it("does not flag a merge guarded with Object.hasOwn and an allowlist", () => {
    const code = [
      "const ALLOWED = ['theme', 'lang'];",
      "function merge(target, source) {",
      "  for (const key in source) {",
      "    if (!Object.hasOwn(source, key) || !ALLOWED.includes(key)) continue;",
      "    target[key] = source[key];",
      "  }",
      "  return target;",
      "}",
    ].join("\n");
    expect(scan(code).findings.filter((f) => f.curse === "genderuwo")).toEqual([]);
  });
});

describe("scan() parse warnings", () => {
  const broken = "function renderUserBio() {\n  const raw = window.location.hash\n  $('#bio').html(raw;\n}\n";
  const fixed = "function renderUserBio() {\n  const raw = window.location.hash;\n  $('#bio').html(raw);\n}\n";

  it("returns a warning with location and an empty graph, without throwing", () => {
    const result = scan(broken);
    expect(result.warning).not.toBeNull();
    expect(result.warning?.message.length).toBeGreaterThan(0);
    expect(result.warning?.line).toBe(3);
    expect(result.warning?.column).toBeGreaterThanOrEqual(0);
    expect(result.graph).toEqual(EMPTY_GRAPH);
    expect(result.findings).toEqual([]);
  });

  it("clears the warning once the code is corrected", () => {
    scan(broken);
    const result = scan(fixed);
    expect(result.warning).toBeNull();
    expect(result.findings.some((f) => f.curse === "tuyul")).toBe(true);
  });
});

describe("scan() deleted-code behavior (Property 9 example)", () => {
  it("returns no findings and no nodes when the source and sink are removed", () => {
    const deleted = "// Legacy Profile Widget (2014)\nfunction renderUserBio() {\n  return;\n}\n";
    const result = scan(deleted);
    expect(result.findings).toEqual([]);
    expect(result.graph).toEqual(EMPTY_GRAPH);
  });
});
