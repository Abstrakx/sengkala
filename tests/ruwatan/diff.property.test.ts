// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Property 19: round-trip diff/patch pada Diff Engine Ruwatan.

import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { applyDiff, buildDiff } from "@/lib/ruwatan/diff";
import { relatedSourcePairArb, sourcePairArb } from "./generators";

describe("Feature: ruwatan-harness, Property 19: Diff/patch round-trip", () => {
  it("applyDiff(original, buildDiff(original, patched)) === patched", () => {
    // **Validates: Requirements 6.7**
    fc.assert(
      fc.property(fc.oneof(sourcePairArb, relatedSourcePairArb), ([original, patched]) => {
        expect(applyDiff(original, buildDiff(original, patched))).toBe(patched);
      }),
      { numRuns: 100 },
    );
  });
});
