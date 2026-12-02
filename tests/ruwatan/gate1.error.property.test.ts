// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: ruwatan-harness, Property 10: An uncaught error during a Benign_Case fails Gate 1 with that error's message
// **Validates: Requirements 3.6**

import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { evaluateGate1 } from "@/lib/ruwatan/gate1";
import type { SandboxInstruction, SandboxOutcome } from "@/lib/ruwatan/sandbox";
import { dynamicFixtureArb } from "./generators";

const learnerCodeArb = fc
  .stringMatching(/^[a-zA-Z0-9_ ]{0,30}$/)
  .map((s) => `var x = 1; // ${s}`);

describe("Property 10: uncaught Benign_Case error fails Gate 1 with that message", () => {
  it("fails Gate 1 and reports the sandbox's error message", async () => {
    await fc.assert(
      fc.asyncProperty(
        dynamicFixtureArb,
        learnerCodeArb,
        fc.nat(),
        fc.string({ minLength: 1, maxLength: 40 }),
        async (fixture, code, idx, message) => {
          const errorIndex = idx % fixture.benignCases.length;
          const errorId = fixture.benignCases[errorIndex].id;
          const runInSandbox = async (instruction: SandboxInstruction): Promise<SandboxOutcome> => {
            if (instruction.caseId === errorId) {
              return { timedOut: false, errorMessage: message } as SandboxOutcome;
            }
            const benign = fixture.benignCases.find((b) => b.id === instruction.caseId);
            return { timedOut: false, result: benign?.expected } as SandboxOutcome;
          };

          const result = await evaluateGate1(fixture, code, runInSandbox);

          expect(result.gate).toBe(1);
          expect(result.passed).toBe(false);
          expect(result.reason).toBe(message);
          const errored = result.cases.find((c) => c.caseId === errorId);
          expect(errored?.passed).toBe(false);
          expect(errored?.errorMessage).toBe(message);
        },
      ),
      { numRuns: 100 },
    );
  });
});
