import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { scan } from "@/lib/scanner";
import { anySource, validSnippetSource } from "./generators";

// 🟢 [PLUMBING / TS HELPERS / TESTS] Property 7, Requirements 7.3.
// WHY: scan() harus murni; id acak atau urutan Map yang bocor ke output publik akan merusak diff Ruwatan.
// Feature: ast-curse-scanner, Property 7: Scan determinism (idempotence)
describe("Feature: ast-curse-scanner, Property 7: Scan determinism (idempotence)", () => {
  it("**Validates: Requirements 7.3** scan() twice on any source deep-equals", () => {
    fc.assert(
      fc.property(anySource, (code) => {
        expect(scan(code)).toEqual(scan(code));
      }),
      { numRuns: 100 },
    );
  });

  it("**Validates: Requirements 7.3** scan() twice on valid snippets deep-equals", () => {
    fc.assert(
      fc.property(validSnippetSource, (code) => {
        expect(scan(code)).toEqual(scan(code));
      }),
      { numRuns: 100 },
    );
  });
});
