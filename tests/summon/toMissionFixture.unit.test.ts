// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Unit test adapter SuspectFile -> MissionFixture. Validates: Requirements 3.6, 4.3
import { describe, expect, it } from "vitest";
import { hasRecognizableCurse, toMissionFixture } from "@/lib/summon/toMissionFixture";
import type { SuspectFile } from "@/lib/summon/types";

function suspect(overrides: Partial<SuspectFile> = {}): SuspectFile {
  return {
    path: "src/app/Widget.js",
    score: 10,
    tag: "LIVE_SANDBOX",
    curses: ["tuyul"],
    source: "el.innerHTML = location.hash;",
    ...overrides,
  };
}

describe("toMissionFixture", () => {
  it("maps a suspect with a recognized curse to a MissionFixture", () => {
    const s = suspect();
    const f = toMissionFixture(s);
    expect(hasRecognizableCurse(s)).toBe(true);
    expect(f.curse).toBe("tuyul");
    expect(f.cwe).toBe("CWE-79");
    expect(f.language).toBe("javascript");
    expect(f.originalSource).toBe(s.source);
    expect(f.requiredGuard).toBe(".text()");
    expect(f.benignCases.length).toBeGreaterThan(0);
    expect(f.exploitPayloads.length).toBeGreaterThan(0);
    expect(f.referencePatch).toContain(".text(");
  });

  it("uses the first recognized curse, skipping unknown labels", () => {
    const f = toMissionFixture(suspect({ curses: ["php-heuristic", "santet"] }));
    expect(f.curse).toBe("santet");
    expect(f.cwe).toBe("CWE-95");
    expect(f.requiredGuard).toBe("JSON.parse");
  });

  it("sets language to jquery for a jQuery suspect", () => {
    const f = toMissionFixture(suspect({ path: "a/menu.js", source: "$('#x').html(location.hash);" }));
    expect(f.language).toBe("jquery");
  });

  it("throws and reports false when no curse is recognizable", () => {
    const s = suspect({ curses: [], tag: "STATIC_RITUAL" });
    expect(hasRecognizableCurse(s)).toBe(false);
    expect(() => toMissionFixture(s)).toThrow();
    const other = suspect({ curses: ["sql-heuristic"] });
    expect(hasRecognizableCurse(other)).toBe(false);
    expect(() => toMissionFixture(other)).toThrow();
  });

  it("derives a deterministic missionId from the path", () => {
    const a = toMissionFixture(suspect());
    const b = toMissionFixture(suspect({ curses: ["santet"], source: "eval(x)" }));
    expect(a.missionId).toBe("summon-src-app-widget-js");
    expect(b.missionId).toBe(a.missionId);
    expect(toMissionFixture(suspect({ path: "other/File.js" })).missionId).not.toBe(a.missionId);
  });
});
