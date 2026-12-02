import { describe, it } from "vitest";
import fc from "fast-check";
import { scan } from "@/lib/scanner";
import { genderuwoSnippet } from "./generators";

// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: ast-curse-scanner, Property 4: Genderuwo detection gated by guard presence
// **Validates: Requirements 5.1, 5.2, 5.3**
const genderuwo = (code: string) => scan(code).findings.filter((f) => f.curse === "genderuwo");

describe("Property 4: Genderuwo detection gated by guard presence", () => {
  it("flags unguarded merges (CWE-1321) and suppresses guarded ones", () => {
    fc.assert(
      fc.property(genderuwoSnippet, (snip) => {
        const bad = genderuwo(snip.vulnerable);
        if (bad.length === 0 || bad.some((f) => f.cwe !== "CWE-1321")) return false;
        return genderuwo(snip.patched).length === 0;
      }),
      { numRuns: 100 },
    );
  });
});
