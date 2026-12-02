// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: ruwatan-harness, Property 12: Every Exploit_Payload is executed exactly once, and the runtime outcome is recorded only after all complete
// **Validates: Requirements 4.1, 4.4, 4.5**

import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { evaluateGate2 } from "@/lib/ruwatan/gate2";
import type { SandboxInstruction, SandboxOutcome } from "@/lib/ruwatan/sandbox";
import { cleanScanResult, dynamicFixtureArb } from "./generators";

const learnerCodeArb = fc
  .stringMatching(/^[a-zA-Z0-9_ ]{0,30}$/)
  .map((s) => `var x = 1; // ${s}`);

describe("Property 12: Every Exploit_Payload is executed exactly once", () => {
  it("runs each same-CWE payload once, in order, and finishes all before returning", async () => {
    await fc.assert(
      fc.asyncProperty(
        dynamicFixtureArb,
        learnerCodeArb,
        fc.array(fc.boolean(), { minLength: 6, maxLength: 6 }),
        async (base, code, markerFlags) => {
          // Semua payload berbagi fixture.cwe agar tidak ada yang disaring.
          // requiredGuard dibuang agar sub-check AST (scan bersih) selalu lulus.
          const { requiredGuard: _guard, ...rest } = base;
          void _guard;
          const fixture = {
            ...rest,
            exploitPayloads: base.exploitPayloads.map((p) => ({ ...p, cwe: base.cwe })),
          };
          const markerById = new Map(
            fixture.exploitPayloads.map((p, i) => [p.id, markerFlags[i % markerFlags.length]]),
          );

          const calls: SandboxInstruction[] = [];
          let inFlight = 0;
          let maxInFlight = 0;
          let completed = 0;
          const runInSandbox = async (instruction: SandboxInstruction): Promise<SandboxOutcome> => {
            calls.push(instruction);
            inFlight++;
            maxInFlight = Math.max(maxInFlight, inFlight);
            await Promise.resolve();
            inFlight--;
            completed++;
            // Marker teramati / dinetralkan; keduanya tidak menghentikan sapuan.
            return { markerObserved: markerById.get(instruction.caseId) === true } as SandboxOutcome;
          };

          const result = await evaluateGate2(fixture, code, runInSandbox, () => cleanScanResult());

          const ids = fixture.exploitPayloads.map((p) => p.id);
          expect(calls.map((c) => c.caseId)).toEqual(ids);
          expect(calls.every((c) => c.kind === "exploit")).toBe(true);
          expect(maxInFlight).toBe(1);
          expect(completed).toBe(ids.length);
          expect(result.cases.map((c) => c.caseId)).toEqual(ids);
          expect(result.passed).toBe(!ids.some((id) => markerById.get(id) === true));
        },
      ),
      { numRuns: 100 },
    );
  });
});
