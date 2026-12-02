// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: ruwatan-harness, Property 21: Verification is deterministic across repeated runs
// **Validates: Requirements 8.1**

import { describe, expect, it, vi } from "vitest";
import fc from "fast-check";
import { runRuwatanWithDeps, type RuwatanDeps } from "@/lib/ruwatan";
import { dynamicFixtureArb, scanResultArb } from "./generators";

describe("Property 21: determinism across repeated runs", () => {
  it("two runs with the same fixture, code, and mocked responses yield equal gate verdicts", async () => {
    await fc.assert(
      fc.asyncProperty(
        dynamicFixtureArb,
        scanResultArb(),
        fc.stringMatching(/^[ a-zA-Z0-9_().;=+'{}\[\]\n-]{0,60}$/),
        fc.boolean(),
        fc.array(fc.boolean(), { minLength: 6, maxLength: 6 }),
        async (fixture, { result }, learnerCode, benignMatch, markerFlags) => {
          const expectedById = new Map(fixture.benignCases.map((c) => [c.id, c.expected]));
          const markerById = new Map(
            fixture.exploitPayloads.map((p, i) => [p.id, markerFlags[i % markerFlags.length]]),
          );

          // Respons mock murni (fungsi dari caseId saja) sehingga deterministik.
          const makeDeps = (): RuwatanDeps => ({
            createSession: async () => ({
              runInSandbox: async (instruction: { caseId: string; kind: string }) =>
                instruction.kind === "benign"
                  ? {
                      timedOut: false,
                      result: benignMatch ? expectedById.get(instruction.caseId) : "__mismatch__",
                    }
                  : { timedOut: false, markerObserved: markerById.get(instruction.caseId) === true },
              teardown: vi.fn(),
            }) as never,
            scan: () => result,
            now: () => new Date(0),
          });

          const first = await runRuwatanWithDeps(fixture, learnerCode, makeDeps());
          const second = await runRuwatanWithDeps(fixture, learnerCode, makeDeps());

          expect(second.gate1.passed).toBe(first.gate1.passed);
          expect(second.gate2.passed).toBe(first.gate2.passed);
        },
      ),
      { numRuns: 100 },
    );
  });
});
