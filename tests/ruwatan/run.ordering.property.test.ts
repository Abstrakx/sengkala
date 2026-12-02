// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: ruwatan-harness, Property 6: Gate 1 always runs to completion before Gate 2 begins
// **Validates: Requirements 3.1**

import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { runRuwatanWithDeps } from "@/lib/ruwatan";
import type { SandboxInstruction, SandboxOutcome, SandboxSession } from "@/lib/ruwatan/sandbox";
import { cleanScanResult, dynamicFixtureArb } from "./generators";

const learnerCodeArb = fc
  .stringMatching(/^[a-zA-Z0-9_ ]{0,30}$/)
  .map((s) => `var x = 1; // ${s}`);

describe("Property 6: Gate 1 completes before Gate 2 begins", () => {
  it("records every benign call before any exploit call, and no exploit call when Gate 1 fails", async () => {
    await fc.assert(
      fc.asyncProperty(
        dynamicFixtureArb,
        learnerCodeArb,
        fc.array(fc.boolean(), { minLength: 6, maxLength: 6 }),
        async (base, code, benignOk) => {
          // Semua payload satu CWE agar tidak disaring; guard dibuang agar sub-check AST lolos.
          const { requiredGuard: _guard, ...rest } = base;
          void _guard;
          const fixture = {
            ...rest,
            exploitPayloads: base.exploitPayloads.map((p) => ({ ...p, cwe: base.cwe })),
          };
          const okById = new Map(
            fixture.benignCases.map((b, i) => [b.id, benignOk[i % benignOk.length]]),
          );
          const expectedById = new Map(fixture.benignCases.map((b) => [b.id, b.expected]));

          const order: Array<{ kind: string; caseId: string }> = [];
          let inFlight = 0;
          let maxInFlight = 0;
          let teardowns = 0;
          const session = {
            runToken: "t",
            frame: undefined,
            teardown: () => {
              teardowns++;
            },
            runInSandbox: async (ins: SandboxInstruction): Promise<SandboxOutcome> => {
              order.push({ kind: ins.kind, caseId: ins.caseId });
              inFlight++;
              maxInFlight = Math.max(maxInFlight, inFlight);
              await Promise.resolve();
              inFlight--;
              if (ins.kind === "benign") {
                // Gagal = hasil yang pasti berbeda dari expected.
                return {
                  result: okById.get(ins.caseId) ? expectedById.get(ins.caseId) : { __mismatch__: true },
                } as SandboxOutcome;
              }
              return { markerObserved: false } as SandboxOutcome;
            },
          } as unknown as SandboxSession;

          const result = await runRuwatanWithDeps(fixture, code, {
            createSession: async () => session,
            scan: () => cleanScanResult(),
            now: () => new Date(0),
          });

          const lastBenign = order.map((o) => o.kind).lastIndexOf("benign");
          const firstExploit = order.findIndex((o) => o.kind === "exploit");
          if (firstExploit !== -1) expect(lastBenign).toBeLessThan(firstExploit);

          const benignIds = fixture.benignCases.map((b) => b.id);
          expect(order.filter((o) => o.kind === "benign").map((o) => o.caseId)).toEqual(benignIds);
          expect(maxInFlight).toBe(1);
          expect(teardowns).toBe(1);

          const exploitCalls = order.filter((o) => o.kind === "exploit");
          if (result.gate1.passed) {
            expect(exploitCalls.map((o) => o.caseId)).toEqual(fixture.exploitPayloads.map((p) => p.id));
            expect(result.gate2.evaluated).toBe(true);
          } else {
            expect(exploitCalls).toHaveLength(0);
            expect(result.gate2.evaluated).toBe(false);
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
