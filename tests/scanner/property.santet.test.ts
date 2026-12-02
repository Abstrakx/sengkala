import { describe, it } from "vitest";
import fc from "fast-check";
import { scan } from "@/lib/scanner";
import { santetSnippet, variableName } from "./generators";

// 🟢 [PLUMBING / TS HELPERS / TESTS] Property 2, Requirements 3.1-3.3.
// Feature: ast-curse-scanner, Property 2: Santet detection on dynamic code execution
const santet = (code: string) => scan(code).findings.filter((f) => f.curse === "santet");

describe("Feature: ast-curse-scanner, Property 2: Santet detection on dynamic code execution", () => {
  it("**Validates: Requirements 3.1, 3.2** flags non-literal values reaching eval / new Function", () => {
    fc.assert(
      fc.property(santetSnippet, (s) => {
        const hits = santet(s.vulnerable);
        return hits.length > 0 && hits.every((h) => h.cwe === "CWE-95");
      }),
      { numRuns: 100 },
    );
  });

  it("**Validates: Requirements 3.3** does not flag literal-only arguments or removed code", () => {
    const literalSnippet = fc
      .record({
        fn: variableName,
        lit: fc.oneof(fc.integer({ min: 0, max: 999 }).map(String), fc.stringMatching(/^[a-z0-9 +]{0,10}$/).map((x) => JSON.stringify(x))),
        sink: fc.constantFrom("eval", "newFunction"),
      })
      .map(({ fn, lit, sink }) =>
        sink === "eval" ? `function ${fn}() {\n  return eval(${lit});\n}\n` : `function ${fn}() {\n  return new Function(${lit})();\n}\n`,
      );
    fc.assert(fc.property(literalSnippet, (code) => santet(code).length === 0), { numRuns: 100 });
    fc.assert(fc.property(santetSnippet, (s) => santet(s.deleted).length === 0), { numRuns: 100 });
  });
});
