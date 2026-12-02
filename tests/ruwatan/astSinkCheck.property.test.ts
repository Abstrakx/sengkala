// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: ruwatan-harness, Property 14: AST sink check outcome is determined by warning presence, matching findings, and guard presence
// **Validates: Requirements 5.2, 5.3, 5.4, 5.5**

import { describe, expect, it, vi } from "vitest";
import fc from "fast-check";
import { checkAstSink } from "@/lib/ruwatan/astSinkCheck";
import type { MissionFixture } from "@/lib/ruwatan/types";
import { scanResultArb } from "./generators";

const GUARDED_CODE = "const data = JSON.parse(input);";
const UNGUARDED_CODE = "const data = input;";

function makeFixture(curse: MissionFixture["curse"], requiredGuard?: string): MissionFixture {
  const fixture: MissionFixture = {
    missionId: "bab-test",
    cwe: "CWE-0",
    curse,
    language: "javascript",
    originalSource: "x",
    benignCases: [],
    exploitPayloads: [],
    referencePatch: "x",
  };
  if (requiredGuard) fixture.requiredGuard = requiredGuard;
  return fixture;
}

describe("Property 14: AST sink check outcome", () => {
  it("passes iff no warning, no matching finding, and guard present (when required)", () => {
    fc.assert(
      fc.property(
        scanResultArb(),
        fc.boolean(), // fixture mendeklarasikan requiredGuard
        fc.boolean(), // learner code memuat guard
        ({ result, missionCurse, hasMatchingFinding }, requireGuard, codeHasGuard) => {
          const scan = vi.fn(() => result);
          const fixture = makeFixture(missionCurse, requireGuard ? "JSON.parse" : undefined);
          const code = codeHasGuard ? GUARDED_CODE : UNGUARDED_CODE;

          const out = checkAstSink(fixture, code, scan);

          expect(scan).toHaveBeenCalledTimes(1);
          expect(scan).toHaveBeenCalledWith(code);

          const guardMissing = requireGuard && !codeHasGuard;
          const expectedPass = result.warning === null && !hasMatchingFinding && !guardMissing;
          expect(out.passed).toBe(expectedPass);

          if (result.warning !== null) {
            expect(out.astWarning).toEqual({
              message: result.warning.message,
              line: result.warning.line,
              column: result.warning.column,
            });
          } else if (hasMatchingFinding) {
            const match = result.findings.find((f) => f.curse === missionCurse)!;
            expect(out.astWarning).toBeNull();
            expect(out.finding?.cwe).toBe(match.cwe);
            const lineById = new Map(result.graph.nodes.map((n) => [n.id, n.lineNumber]));
            const expectedLines = [
              ...new Set(match.pathNodeIds.map((id) => lineById.get(id)!)),
            ].sort((a, b) => a - b);
            expect(out.finding?.lineNumbers).toEqual(expectedLines);
          } else if (guardMissing) {
            expect(out.missingGuard).toBe("JSON.parse");
          } else {
            expect(out.reason).toBe("ok");
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
