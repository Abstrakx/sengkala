import fc from "fast-check";
import { describe, it, expect } from "vitest";
import { scan } from "@/lib/scanner";
import { anySource, corruptedSnippet, printableAscii } from "./generators";

// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: ast-curse-scanner, Property 6: Parse error robustness
// **Validates: Requirements 9.1, 9.2, 9.3, 9.6**

/** scan() tidak boleh melempar; jika ada warning, bentuknya lengkap dan hasil kosong. */
function robust(source: string): boolean {
  let result: ReturnType<typeof scan>;
  try {
    result = scan(source);
  } catch {
    return false;
  }
  const { warning, graph, findings } = result;
  if (warning === null) return true;
  return (
    typeof warning.message === "string" &&
    warning.message.length > 0 &&
    Number.isInteger(warning.line) &&
    warning.line >= 1 &&
    Number.isInteger(warning.column) &&
    warning.column >= 0 &&
    graph.nodes.length === 0 &&
    graph.edges.length === 0 &&
    findings.length === 0
  );
}

describe("Feature: ast-curse-scanner, Property 6: Parse error robustness", () => {
  it("never throws and returns a well-formed warning with empty results for any source", () => {
    fc.assert(fc.property(anySource, robust), { numRuns: 100 });
  });

  it("holds for corrupted snippets", () => {
    fc.assert(fc.property(corruptedSnippet, robust), { numRuns: 100 });
  });

  it("holds for arbitrary printable ASCII", () => {
    fc.assert(fc.property(printableAscii, robust), { numRuns: 100 });
  });

  it("reports a warning for at least one corrupted input (sanity)", () => {
    expect(scan("function (").warning).not.toBeNull();
  });
});
