import fc from "fast-check";
import { describe, it } from "vitest";
import { scan } from "@/lib/scanner";
import { anySource, validSnippetSource } from "./generators";

// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: ast-curse-scanner, Property 5: RajahGraphData structural invariant
// **Validates: Requirements 6.2, 6.3, 6.4**

const KINDS = new Set(["source", "transform", "sink"]);
const STATUSES = new Set(["cursed", "cleansed"]);

function graphIsValid(source: string): boolean {
  const { graph } = scan(source);
  const ids = new Set(graph.nodes.map((n) => n.id));
  if (ids.size !== graph.nodes.length) return false;
  const nodesOk = graph.nodes.every(
    (n) => Number.isInteger(n.lineNumber) && n.lineNumber >= 1 && KINDS.has(n.kind) && STATUSES.has(n.status),
  );
  const edgesOk = graph.edges.every((e) => ids.has(e.source) && ids.has(e.target));
  return nodesOk && edgesOk;
}

describe("Feature: ast-curse-scanner, Property 5: RajahGraphData structural invariant", () => {
  it("keeps valid node fields, unique ids, and edges that reference existing nodes", () => {
    fc.assert(fc.property(validSnippetSource, graphIsValid), { numRuns: 100 });
  });

  it("holds for arbitrary input too (empty graph is trivially valid)", () => {
    fc.assert(fc.property(anySource, graphIsValid), { numRuns: 100 });
    fc.assert(fc.property(fc.constant(""), graphIsValid), { numRuns: 100 });
  });
});
