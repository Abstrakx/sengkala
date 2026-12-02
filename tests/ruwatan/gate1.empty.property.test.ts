// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: ruwatan-harness, Property 9: Functionally-empty Learner_Code always fails Gate 1 with a fixed reason
// **Validates: Requirements 3.5**

import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { evaluateGate1 } from "@/lib/ruwatan/gate1";
import type { SandboxInstruction, SandboxOutcome } from "@/lib/ruwatan/sandbox";
import { dynamicFixtureArb, functionallyEmptyCodeArb } from "./generators";

describe("Property 9: Functionally-empty Learner_Code always fails Gate 1", () => {
  it("fails with 'no-functional-code' and never calls the sandbox", async () => {
    await fc.assert(
      fc.asyncProperty(dynamicFixtureArb, functionallyEmptyCodeArb, async (fixture, code) => {
        const calls: SandboxInstruction[] = [];
        const runInSandbox = async (instruction: SandboxInstruction): Promise<SandboxOutcome> => {
          calls.push(instruction);
          return {} as SandboxOutcome;
        };

        const result = await evaluateGate1(fixture, code, runInSandbox);

        expect(result.gate).toBe(1);
        expect(result.passed).toBe(false);
        expect(result.reason).toBe("no-functional-code");
        expect(calls).toHaveLength(0);
      }),
      { numRuns: 100 },
    );
  });
});
