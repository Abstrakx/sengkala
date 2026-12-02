// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: ruwatan-harness, Property 15: Gate 2 passes if and only if both sub-checks pass
// **Validates: Requirements 5.6, 5.7**

import { describe, expect, it, vi } from "vitest";
import fc from "fast-check";
import { evaluateGate2 } from "@/lib/ruwatan/gate2";
import type { MissionFixture } from "@/lib/ruwatan/types";
import { missionFixtureArb, scanResultArb } from "./generators";

describe("Property 15: Gate 2 AND rule", () => {
  it("passes iff no exploit marker observed AND AST sink check passes", async () => {
    await fc.assert(
      fc.asyncProperty(
        missionFixtureArb({ language: "javascript" }),
        scanResultArb(),
        fc.array(fc.boolean(), { minLength: 6, maxLength: 6 }),
        async (baseFixture, { result }, markerFlags) => {
          // Semua payload relevan (cwe == fixture.cwe); tanpa requiredGuard agar
          // sub-check AST hanya ditentukan oleh warning/finding dari scan mock.
          const fixture: MissionFixture = {
            ...baseFixture,
            requiredGuard: undefined,
            exploitPayloads: baseFixture.exploitPayloads.map((p) => ({ ...p, cwe: baseFixture.cwe })),
          };
          // Selaraskan curse misi dengan generator scan agar hasMatchingFinding valid.
          const matching = result.findings.find((f) => f.curse === fixture.curse) !== undefined;
          const astExpected = result.warning === null && !matching;

          const markerById = new Map(
            fixture.exploitPayloads.map((p, i) => [p.id, markerFlags[i % markerFlags.length]]),
          );
          const runInSandbox = vi.fn(async (instruction: { caseId: string }) => ({
            caseId: instruction.caseId,
            markerObserved: markerById.get(instruction.caseId) === true,
          }));
          const scan = vi.fn(() => result);

          const gate = await evaluateGate2(
            fixture,
            "const x = 1;",
            runInSandbox as never,
            scan,
          );

          const runtimeExpected = [...markerById.values()].every((m) => !m);
          expect(scan).toHaveBeenCalledTimes(1);
          expect(gate.passed).toBe(runtimeExpected && astExpected);
        },
      ),
      { numRuns: 100 },
    );
  });

  it("evaluates both sub-checks even when runtime fails", async () => {
    const fixture: MissionFixture = {
      missionId: "bab-x",
      cwe: "CWE-1",
      curse: "tuyul",
      language: "javascript",
      originalSource: "x",
      referencePatch: "x",
      benignCases: [],
      exploitPayloads: [{ id: "p1", cwe: "CWE-1", marker: "PWNED", run: () => "PWNED" }],
    };
    const scan = vi.fn(() => ({ graph: { nodes: [], edges: [] }, findings: [], warning: null }));
    const gate = await evaluateGate2(
      fixture,
      "const x = 1;",
      (async () => ({ markerObserved: true })) as never,
      scan,
    );
    expect(scan).toHaveBeenCalledTimes(1);
    expect(gate.passed).toBe(false);
  });
});
