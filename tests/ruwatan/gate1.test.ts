// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Unit tests evaluateGate1. **Validates: Requirements 3.3, 3.4, 3.5, 3.6**
import { describe, it, expect } from "vitest";
import { evaluateGate1 } from "@/lib/ruwatan/gate1";
import type { SandboxInstruction, SandboxOutcome } from "@/lib/ruwatan/sandbox";
import type { MissionFixture } from "@/lib/ruwatan/types";

const fixture: MissionFixture = {
  missionId: "t",
  cwe: "CWE-79",
  curse: "tuyul",
  language: "javascript",
  originalSource: "",
  benignCases: [
    { id: "a", run: () => 1, expected: { v: 1 } },
    { id: "b", run: () => 2, expected: [2] },
    { id: "c", run: () => 3, expected: 3 },
  ],
  exploitPayloads: [],
  referencePatch: "",
};

const code = "var x = 1;";

function makeRunner(outcomes: Record<string, SandboxOutcome>) {
  const calls: string[] = [];
  const run = async (i: SandboxInstruction): Promise<SandboxOutcome> => {
    calls.push(i.caseId);
    return outcomes[i.caseId];
  };
  return { calls, run };
}

describe("evaluateGate1", () => {
  it("passes when every case matches expected", async () => {
    const { run, calls } = makeRunner({
      a: { result: { v: 1 }, timedOut: false },
      b: { result: [2], timedOut: false },
      c: { result: 3, timedOut: false },
    });
    const r = await evaluateGate1(fixture, code, run);
    expect(r).toMatchObject({ gate: 1, passed: true, reason: "ok" });
    expect(r.cases.every((c) => c.passed)).toBe(true);
    expect(calls).toEqual(["a", "b", "c"]);
  });

  it("fails with case-mismatch on a single mismatch and still runs the rest", async () => {
    const { run, calls } = makeRunner({
      a: { result: { v: 1 }, timedOut: false },
      b: { result: [9], timedOut: false },
      c: { result: 3, timedOut: false },
    });
    const r = await evaluateGate1(fixture, code, run);
    expect(r.passed).toBe(false);
    expect(r.reason).toBe("case-mismatch");
    expect(r.cases.map((c) => c.passed)).toEqual([true, false, true]);
    expect(r.cases[1].actual).toEqual([9]);
    expect(calls).toHaveLength(3);
  });

  it.each(["", "   \n", "// only comment", "/* block */\n// more"])(
    "fails no-functional-code without touching the sandbox for %j",
    async (src) => {
      const { run, calls } = makeRunner({});
      const r = await evaluateGate1(fixture, src, run);
      expect(r).toMatchObject({ passed: false, reason: "no-functional-code", cases: [] });
      expect(calls).toHaveLength(0);
    },
  );

  it("reports a throwing case with its error message and continues", async () => {
    const { run, calls } = makeRunner({
      a: { timedOut: false, errorMessage: "boom" },
      b: { result: [2], timedOut: false },
      c: { result: 3, timedOut: false },
    });
    const r = await evaluateGate1(fixture, code, run);
    expect(r.passed).toBe(false);
    expect(r.reason).toBe("boom");
    expect(r.cases[0]).toMatchObject({ caseId: "a", passed: false, errorMessage: "boom" });
    expect(calls).toEqual(["a", "b", "c"]);
  });

  it("stops after a timeout and reports reason 'timeout'", async () => {
    const { run, calls } = makeRunner({
      a: { result: { v: 1 }, timedOut: false },
      b: { timedOut: true },
      c: { result: 3, timedOut: false },
    });
    const r = await evaluateGate1(fixture, code, run);
    expect(r.passed).toBe(false);
    expect(r.reason).toBe("timeout");
    expect(r.cases).toHaveLength(2);
    expect(r.cases[1]).toMatchObject({ caseId: "b", passed: false, errorMessage: "timeout" });
    expect(calls).toEqual(["a", "b"]);
  });
});
