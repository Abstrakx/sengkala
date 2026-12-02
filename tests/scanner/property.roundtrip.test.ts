import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { scan } from "@/lib/scanner";
import { validSnippetSource } from "./generators";

// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: ast-curse-scanner, Property 8: RajahGraphData JSON round-trip
// **Validates: Requirements 6.8**

describe("Feature: ast-curse-scanner, Property 8: RajahGraphData JSON round-trip", () => {
  it("round-trips graphs from valid snippets through JSON unchanged", () => {
    fc.assert(
      fc.property(validSnippetSource, (source) => {
        const { graph } = scan(source);
        expect(JSON.parse(JSON.stringify(graph))).toEqual(graph);
      }),
      { numRuns: 100 },
    );
  });

  it("round-trips the empty graph", () => {
    const { graph } = scan("");
    expect(JSON.parse(JSON.stringify(graph))).toEqual(graph);
    const empty = { nodes: [], edges: [] };
    expect(JSON.parse(JSON.stringify(empty))).toEqual(empty);
  });
});
