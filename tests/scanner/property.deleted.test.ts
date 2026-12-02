import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { scan } from "@/lib/scanner";
import { curseSnippet } from "./generators";

// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: ast-curse-scanner, Property 9: Deleted-code yields no findings of either status
// **Validates: Requirements 8.4**
describe("Property 9: Deleted-code yields no findings of either status", () => {
  it("returns no findings and no cursed/cleansed nodes when source and sink are removed", () => {
    fc.assert(
      fc.property(curseSnippet, (snip) => {
        const result = scan(snip.deleted);
        expect(result.findings).toEqual([]);
        expect(result.graph.nodes.filter((n) => n.status === "cursed")).toHaveLength(0);
        expect(result.graph.nodes.filter((n) => n.status === "cleansed")).toHaveLength(0);
      }),
      { numRuns: 100 },
    );
  });
});
