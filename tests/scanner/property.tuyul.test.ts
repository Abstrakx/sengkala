import fc from "fast-check";
import { describe, it } from "vitest";
import { scan } from "@/lib/scanner";
import { tuyulSnippet } from "./generators";

// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: ast-curse-scanner, Property 1: Tuyul detection on tainted DOM sinks
// **Validates: Requirements 2.1, 2.2, 2.3, 2.4**

describe("Feature: ast-curse-scanner, Property 1: Tuyul detection on tainted DOM sinks", () => {
  it("flags tainted source -> (re-assignment chain) -> DOM sink as tuyul CWE-79 with a connected path", () => {
    fc.assert(
      fc.property(tuyulSnippet, ({ vulnerable }) => {
        const { findings, graph, warning } = scan(vulnerable);
        if (warning !== null) return false;

        const hits = findings.filter((f) => f.curse === "tuyul" && f.cwe === "CWE-79");
        if (hits.length === 0) return false;

        const ids = new Set(graph.nodes.map((n) => n.id));
        return hits.some((f) => {
          const p = f.pathNodeIds;
          return (
            p.length >= 2 &&
            p[0] === f.sourceNodeId &&
            p[p.length - 1] === f.sinkNodeId &&
            p.every((id) => ids.has(id)) &&
            graph.nodes.some((n) => n.id === f.sinkNodeId && n.kind === "sink" && n.status === "cursed")
          );
        });
      }),
      { numRuns: 100 },
    );
  });

  it("does not leave cursed tuyul nodes when the sink is replaced by a safe text API", () => {
    fc.assert(
      fc.property(tuyulSnippet, ({ patched }) => {
        const { graph, warning } = scan(patched);
        return warning === null && !graph.nodes.some((n) => n.curse === "tuyul" && n.status === "cursed");
      }),
      { numRuns: 100 },
    );
  });
});
