// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Task 8.11: bug di satu rule tidak boleh membuat scan() melempar error (Requirement 9.6).

import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/scanner/rules/tuyul", () => ({
  detectTuyul: () => {
    throw new Error("boom");
  },
}));

import { scan } from "@/lib/scanner";

describe("scan() internal error handling", () => {
  it("returns an Internal analysis error warning with empty results when a rule throws", () => {
    const source = "const q = location.hash;\ndocument.body.innerHTML = q;\n";
    let result: ReturnType<typeof scan> | undefined;
    expect(() => {
      result = scan(source);
    }).not.toThrow();
    expect(result).toEqual({
      graph: { nodes: [], edges: [] },
      findings: [],
      warning: { message: "Internal analysis error", line: 1, column: 0 },
    });
  });
});
