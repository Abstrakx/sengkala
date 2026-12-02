import { describe, expect, it } from "vitest";
import { scan } from "@/lib/scanner";

// 🟢 [PLUMBING / TS HELPERS / TESTS] Banaspati (CWE-89), Requirement 4.1-4.4.
const wrap = (body: string) => `function f(db, id) {\n  ${body}\n}\n`;
const curses = (code: string) => scan(code).findings.filter((f) => f.curse === "banaspati");

describe("detectBanaspati", () => {
  it("flags template literal interpolation (4.1)", () => {
    const hits = curses(wrap("return db.query(`SELECT * FROM t WHERE id = ${id}`);"));
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].cwe).toBe("CWE-89");
  });

  it("flags + concatenation (4.2) and matches keywords case-insensitively (4.3)", () => {
    expect(curses(wrap('return db.query("UpDaTe t SET a = " + id);')).length).toBeGreaterThan(0);
    expect(curses(wrap('return db.query("insert into t values (" + id + ")");')).length).toBeGreaterThan(0);
  });

  it("does not flag an interpolation-free literal query", () => {
    const res = scan(wrap('return db.query("SELECT * FROM t");'));
    expect(res.findings.filter((f) => f.curse === "banaspati")).toHaveLength(0);
  });

  it("treats placeholders with a separate params argument as cleansed (4.4)", () => {
    const res = scan(wrap('return db.query("SELECT * FROM t WHERE id = ?", [id]);'));
    expect(res.findings.filter((f) => f.curse === "banaspati")).toHaveLength(0);
  });
});
