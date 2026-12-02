// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Unit test buildDiff: output DiffLine[] persis untuk pasangan sumber kecil.
// Validates: Requirements 6.1, 6.3

import { describe, expect, it } from "vitest";
import { buildDiff } from "@/lib/ruwatan/diff";

describe("buildDiff", () => {
  it("marks every line unchanged for identical sources", () => {
    expect(buildDiff("a\nb", "a\nb")).toEqual([
      { line: "a", marker: "unchanged" },
      { line: "b", marker: "unchanged" },
    ]);
  });

  it("marks inserted lines as added", () => {
    expect(buildDiff("a\nc", "a\nb\nc")).toEqual([
      { line: "a", marker: "unchanged" },
      { line: "b", marker: "added" },
      { line: "c", marker: "unchanged" },
    ]);
  });

  it("marks deleted lines as removed", () => {
    expect(buildDiff("a\nb\nc", "a\nc")).toEqual([
      { line: "a", marker: "unchanged" },
      { line: "b", marker: "removed" },
      { line: "c", marker: "unchanged" },
    ]);
  });

  it("emits removed before added for a replaced line", () => {
    expect(buildDiff("a\nb\nc", "a\nx\nc")).toEqual([
      { line: "a", marker: "unchanged" },
      { line: "b", marker: "removed" },
      { line: "x", marker: "added" },
      { line: "c", marker: "unchanged" },
    ]);
  });

  it("treats two empty sources as one unchanged empty line", () => {
    expect(buildDiff("", "")).toEqual([{ line: "", marker: "unchanged" }]);
  });

  it("diffs an empty original against new content", () => {
    expect(buildDiff("", "a")).toEqual([
      { line: "", marker: "removed" },
      { line: "a", marker: "added" },
    ]);
  });

  it("ignores CRLF vs LF differences", () => {
    expect(buildDiff("a\r\nb", "a\nb")).toEqual([
      { line: "a", marker: "unchanged" },
      { line: "b", marker: "unchanged" },
    ]);
  });
});
