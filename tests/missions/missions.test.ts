// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Invarian konten misi: urutan bab, tangga petunjuk Socratic, dan aturan copy design system.

import { describe, expect, it } from "vitest";
import { MISSIONS } from "@/missions";

describe("Kitab Primbon missions", () => {
  it("has the four curses in chapter order", () => {
    expect(MISSIONS.map((m) => m.id)).toEqual(["tuyul", "santet", "banaspati", "genderuwo"]);
    expect(MISSIONS.map((m) => m.chapter)).toEqual([1, 2, 3, 4]);
  });

  for (const mission of MISSIONS) {
    describe(mission.id, () => {
      it("points sinkLine at a real line of the vulnerable code", () => {
        const lines = mission.vulnerableCode.split("\n");
        expect(mission.sinkLine).toBeGreaterThanOrEqual(1);
        expect(lines[mission.sinkLine - 1]?.trim().length).toBeGreaterThan(0);
      });

      it("has a reference patch that differs from the vulnerable code", () => {
        expect(mission.referencePatch).not.toBe(mission.vulnerableCode);
      });

      it("has Gate 1 cases and Gate 2 payloads", () => {
        expect(mission.functionalCases.length).toBeGreaterThan(0);
        expect(mission.exploitPayloads.length).toBeGreaterThan(0);
      });

      it("never spoils the fix in Hint 1 or Hint 2", () => {
        const fixLines = mission.referencePatch
          .split("\n")
          .filter((line) => !mission.vulnerableCode.split("\n").includes(line))
          .map((line) => line.trim())
          .filter((line) => line.length > 0 && !line.startsWith("//"));
        expect(fixLines.length).toBeGreaterThan(0);
        for (const hint of mission.hints.slice(0, 2)) {
          for (const line of fixLines) expect(hint).not.toContain(line);
        }
      });

      it("never pastes a full patched line, even in Hint 3", () => {
        for (const line of mission.referencePatch.split("\n").map((l) => l.trim())) {
          if (line.length < 12 || line.startsWith("//")) continue;
          if (mission.vulnerableCode.includes(line)) continue;
          expect(mission.hints[2]).not.toContain(line);
        }
      });

      it("uses no em dashes in learner-facing copy", () => {
        const copy = [
          mission.title,
          mission.summary,
          mission.objective,
          ...mission.hints,
          mission.postmortem.title,
          mission.postmortem.body,
        ];
        for (const text of copy) expect(text).not.toContain("\u2014");
      });
    });
  }
});
