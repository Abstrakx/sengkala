import { describe, it } from "vitest";
import fc from "fast-check";
import { scan } from "@/lib/scanner";
import { banaspatiSnippet } from "./generators";

// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: ast-curse-scanner, Property 3: Banaspati detection on SQL string building
// **Validates: Requirements 4.1, 4.2, 4.3**
describe("Feature: ast-curse-scanner, Property 3: Banaspati detection on SQL string building", () => {
  it("flags SQL string building (template or +) with CWE-89 in vulnerable snippets", () => {
    fc.assert(
      fc.property(banaspatiSnippet, (snippet) => {
        const { findings, warning } = scan(snippet.vulnerable);
        const hits = findings.filter((f) => f.curse === "banaspati");
        return warning === null && hits.length > 0 && hits.every((f) => f.cwe === "CWE-89");
      }),
      { numRuns: 100 },
    );
  });

  it("does not flag the parameterized (patched) form", () => {
    fc.assert(
      fc.property(banaspatiSnippet, (snippet) => {
        const { findings, warning } = scan(snippet.patched);
        return warning === null && findings.every((f) => f.curse !== "banaspati");
      }),
      { numRuns: 100 },
    );
  });
});
