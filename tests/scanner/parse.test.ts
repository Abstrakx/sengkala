import { describe, expect, it } from "vitest";
import { parse } from "@/lib/scanner/parse";

// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Unit test parser: sukses untuk JS/JSX/TS, warning terstruktur untuk syntax error.

describe("parse()", () => {
  it.each([
    ["JavaScript", "const a = 1; function f(x) { return x + a; }"],
    ["JSX", "const el = <div className=\"a\">{name}</div>;"],
    ["TypeScript", "interface P { id: number } const f = (p: P): number => p.id;"],
  ])("parses %s into an AST", (_label, code) => {
    const result = parse(code);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.ast.type).toBe("File");
    }
  });

  it.each([
    ["unclosed brace", "function f( {"],
    ["unterminated string", "const s = 'abc;"],
    ["multiline error", "const a = 1;\nconst b = ;\n"],
  ])("returns a populated warning for %s", (_label, code) => {
    const result = parse(code);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.warning.message.length).toBeGreaterThan(0);
      expect(result.warning.line).toBeGreaterThanOrEqual(1);
      expect(result.warning.column).toBeGreaterThanOrEqual(0);
    }
  });

  it("reports the error line for multiline input", () => {
    const result = parse("const a = 1;\nconst b = ;\n");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.warning.line).toBe(2);
  });
});
