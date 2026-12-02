// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: ruwatan-harness, Property 13: Gate 2 runtime outcome reflects exploit marker observation
// **Validates: Requirements 4.2, 4.3**

import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { evaluateGate2 } from "@/lib/ruwatan/gate2";
import type { SandboxInstruction, SandboxOutcome } from "@/lib/ruwatan/sandbox";
import { cleanScanResult, dynamicFixtureArb } from "./generators";

const learnerCode = "var x = 1;";

/** Per payload: marker teramati atau tidak, dengan/ tanpa error (bukan timeout/terminated). */
const observationArb = fc.record({
  markerObserved: fc.boolean(),
  errorMessage: fc.option(fc.constantFrom("boom", "TypeError: x"), { nil: undefined }),
});

describe("Property 13: Gate 2 runtime outcome reflects marker observation", () => {
  it("fails iff any exploit payload's marker was observed; error without marker is neutralised", async () => {
    await fc.assert(
      fc.asyncProperty(
        dynamicFixtureArb,
        fc.array(observationArb, { minLength: 6, maxLength: 6 }),
        async (generated, observations) => {
          // Seluruh payload memakai cwe fixture; requiredGuard dibuang agar AST check selalu lulus.
          const fixture = {
            ...generated,
            requiredGuard: undefined,
            exploitPayloads: generated.exploitPayloads.map((p) => ({ ...p, cwe: generated.cwe })),
          };
          const obsById = new Map(
            fixture.exploitPayloads.map((p, i) => [p.id, observations[i % observations.length]]),
          );

          const runInSandbox = async (instruction: SandboxInstruction): Promise<SandboxOutcome> => {
            const obs = obsById.get(instruction.caseId)!;
            return {
              timedOut: false,
              result: undefined,
              markerObserved: obs.markerObserved,
              ...(obs.errorMessage !== undefined ? { errorMessage: obs.errorMessage } : {}),
            } as SandboxOutcome;
          };

          const result = await evaluateGate2(fixture, learnerCode, runInSandbox, () => cleanScanResult());

          const anyMarker = fixture.exploitPayloads.some((p) => obsById.get(p.id)!.markerObserved);
          expect(result.gate).toBe(2);
          expect(result.passed).toBe(!anyMarker);
          expect(result.cases).toHaveLength(fixture.exploitPayloads.length);
          for (const c of result.cases) {
            const obs = obsById.get(c.caseId)!;
            expect(c.markerObserved).toBe(obs.markerObserved);
            expect(c.passed).toBe(!obs.markerObserved);
          }
          if (anyMarker) expect(result.reason).toBe("exploit-payload-succeeded");
          else expect(result.reason).toBe("ok");
        },
      ),
      { numRuns: 100 },
    );
  });
});
