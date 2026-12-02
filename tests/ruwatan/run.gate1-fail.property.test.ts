// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: ruwatan-harness, Property 11: Gate 1 failure always skips Gate 2
// **Validates: Requirements 3.7**

import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { runRuwatanWithDeps, type RuwatanDeps } from "@/lib/ruwatan";
import type { SandboxInstruction, SandboxOutcome, SandboxSession } from "@/lib/ruwatan/sandbox";
import { cleanScanResult, dynamicFixtureArb } from "./generators";

type Cause = "mismatch" | "empty" | "timeout" | "error";

const causeArb = fc.constantFrom<Cause>("mismatch", "empty", "timeout", "error");

const goodCodeArb = fc
  .stringMatching(/^[a-zA-Z0-9_ ]{0,30}$/)
  .map((s) => `var x = 1; // ${s}`);

describe("Property 11: Gate 1 failure always skips Gate 2", () => {
  it("returns evaluated:false for Gate 2, with no exploit runs and no scan call", async () => {
    await fc.assert(
      fc.asyncProperty(
        dynamicFixtureArb,
        causeArb,
        goodCodeArb,
        fc.nat(),
        async (fixture, cause, goodCode, idx) => {
          const badId = fixture.benignCases[idx % fixture.benignCases.length].id;
          const code = cause === "empty" ? "   // nothing\n" : goodCode;

          let exploitCalls = 0;
          let scanCalls = 0;
          let teardowns = 0;

          const runInSandbox = async (ins: SandboxInstruction): Promise<SandboxOutcome> => {
            if (ins.kind === "exploit") {
              exploitCalls++;
              return { timedOut: false, result: "x", markerObserved: false };
            }
            const benign = fixture.benignCases.find((b) => b.id === ins.caseId);
            if (ins.caseId === badId) {
              if (cause === "mismatch") return { timedOut: false, result: { __wrong__: true } };
              if (cause === "timeout") return { timedOut: true };
              if (cause === "error") return { timedOut: false, errorMessage: "boom" };
            }
            return { timedOut: false, result: benign?.expected };
          };

          const session = {
            runToken: "t",
            frame: {} as HTMLIFrameElement,
            runInSandbox,
            teardown: () => {
              teardowns++;
            },
          } as SandboxSession;

          const deps: RuwatanDeps = {
            createSession: async () => session,
            scan: () => {
              scanCalls++;
              return cleanScanResult();
            },
            now: () => new Date(0),
          };

          const result = await runRuwatanWithDeps(fixture, code, deps);

          expect(result.gate1.passed).toBe(false);
          expect(result.gate2.gate).toBe(2);
          expect(result.gate2.evaluated).toBe(false);
          expect(result.gate2.passed).toBe(false);
          expect(exploitCalls).toBe(0);
          expect(scanCalls).toBe(0);
          expect(result.receipt).toBeNull();
          expect(result.diff).toBeNull();
          expect(teardowns).toBe(1);
        },
      ),
      { numRuns: 100 },
    );
  });
});
