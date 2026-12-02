// 🟢 [PLUMBING / TS HELPERS / TESTS]
import { describe, it } from "vitest";
import fc from "fast-check";
import { buildDiff } from "../../src/lib/ruwatan/diff";
import { multiLineSourceArb } from "./generators";

describe("Diff Engine: identical source", () => {
  // Feature: ruwatan-harness, Property 20: Identical source yields an all-unchanged diff
  it("Property 20: buildDiff(s, s) marks every line unchanged and reproduces s", () => {
    // **Validates: Requirements 6.8**
    fc.assert(
      fc.property(multiLineSourceArb, (source) => {
        const diff = buildDiff(source, source);
        const allUnchanged = diff.every((d) => d.marker === "unchanged");
        const sameLines = diff.map((d) => d.line).join("\n") === source;
        return diff.length === source.split("\n").length && allUnchanged && sameLines;
      }),
      { numRuns: 100 },
    );
  });
});
