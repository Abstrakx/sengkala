// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: ruwatan-harness, Property 7: Every Benign_Case is executed exactly once
// **Validates: Requirements 3.2**

import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { evaluateGate1 } from "@/lib/ruwatan/gate1";
import type { SandboxInstruction, SandboxOutcome } from "@/lib/ruwatan/sandbox";
import { dynamicFixtureArb } from "./generators";

/** Kode learner non-kosong: selalu diawali pernyataan fungsional. */
const learnerCodeArb = fc
  .stringMatching(/^[a-zA-Z0-9_ ]{0,30}$/)
  .map((s) => `var x = 1; // ${s}`);

describe("Property 7: Every Benign_Case is executed exactly once", () => {
  it("calls runInSandbox once per Benign_Case, in fixture order, with kind 'benign'", async () => {
    await fc.assert(
      fc.asyncProperty(dynamicFixtureArb, learnerCodeArb, async (fixture, code) => {
        const calls: SandboxInstruction[] = [];
        const runInSandbox = async (instruction: SandboxInstruction): Promise<SandboxOutcome> => {
          calls.push(instruction);
          const benign = fixture.benignCases.find((b) => b.id === instruction.caseId);
          return { result: benign?.expected } as SandboxOutcome;
        };

        const result = await evaluateGate1(fixture, code, runInSandbox);

        expect(calls.map((c) => c.caseId)).toEqual(fixture.benignCases.map((b) => b.id));
        expect(calls.every((c) => c.kind === "benign")).toBe(true);
        expect(result.cases.map((c) => c.caseId)).toEqual(fixture.benignCases.map((b) => b.id));
      }),
      { numRuns: 100 },
    );
  });
});
