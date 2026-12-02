// 🟢 [PLUMBING / TS HELPERS / TESTS]
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { evaluateGate1 } from "../../src/lib/ruwatan/gate1";
import type { SandboxInstruction, SandboxOutcome } from "../../src/lib/ruwatan/sandbox";
import type { MissionFixture } from "../../src/lib/ruwatan/types";

// Nilai expected JSON-like; "actual berbeda" dibuat dengan membungkusnya sehingga pasti tidak sama.
const expectedArb = fc.oneof(
  fc.integer(),
  fc.string(),
  fc.boolean(),
  fc.array(fc.integer(), { maxLength: 4 }),
  fc.dictionary(fc.string({ minLength: 1, maxLength: 5 }), fc.integer(), { maxKeys: 3 }),
);

const scenarioArb = fc.array(fc.record({ expected: expectedArb, matches: fc.boolean() }), {
  minLength: 1,
  maxLength: 6,
});

const codeArb = fc.string({ minLength: 1, maxLength: 40 }).map((s) => `var x = ${JSON.stringify(s)};`);

describe("Gate 1: per-case matching", () => {
  // Feature: ruwatan-harness, Property 8: Gate 1 outcome reflects per-case matching
  it("Property 8: passes iff every case matches; failing cases have actual != expected", async () => {
    // **Validates: Requirements 3.3, 3.4**
    await fc.assert(
      fc.asyncProperty(scenarioArb, codeArb, async (scenario, code) => {
        const behaviour = new Map(scenario.map((c, i) => [`case-${i}`, c]));
        const fixture = {
          missionId: "m",
          cwe: "CWE-0",
          curse: "tuyul",
          language: "javascript",
          originalSource: "",
          benignCases: scenario.map((c, i) => ({ id: `case-${i}`, run: () => null, expected: c.expected })),
          exploitPayloads: [],
          referencePatch: "",
        } as MissionFixture;

        const runInSandbox = async (ins: SandboxInstruction): Promise<SandboxOutcome> => {
          const c = behaviour.get(ins.caseId)!;
          return { timedOut: false, result: c.matches ? structuredClone(c.expected) : { __different: c.expected } };
        };

        const result = await evaluateGate1(fixture, code, runInSandbox);
        const allMatch = scenario.every((c) => c.matches);

        expect(result.passed).toBe(allMatch);
        if (allMatch) {
          expect(result.reason).toBe("ok");
          expect(result.cases.every((c) => c.passed)).toBe(true);
        } else {
          const failing = result.cases.filter((c) => !c.passed);
          expect(failing.length).toBeGreaterThan(0);
          for (const f of failing) {
            expect(behaviour.get(f.caseId)!.matches).toBe(false);
          }
          // setiap case yang tidak cocok dilaporkan gagal
          const expectedFailIds = scenario.map((c, i) => (c.matches ? null : `case-${i}`)).filter(Boolean);
          expect(failing.map((f) => f.caseId)).toEqual(expectedFailIds);
        }
        return true;
      }),
      { numRuns: 100 },
    );
  });
});
