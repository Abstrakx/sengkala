// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: ruwatan-harness, Property 17: Verification_Receipt is generated if and only if both gates passed, with correct fields
// **Validates: Requirements 6.2, 6.4**

import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import fc from "fast-check";
import { runRuwatanWithDeps, type RuwatanDeps } from "@/lib/ruwatan";
import type { MissionFixture } from "@/lib/ruwatan/types";
import { cleanScanResult, dynamicFixtureArb } from "./generators";

describe("Property 17: Verification_Receipt iff both gates passed", () => {
  it("emits a receipt with correct fields only when gate1 and gate2 both pass", async () => {
    await fc.assert(
      fc.asyncProperty(
        dynamicFixtureArb,
        fc.string({ maxLength: 60 }),
        fc.boolean(), // benign cases sesuai expected?
        fc.boolean(), // exploit marker teramati?
        fc.date({ min: new Date("2000-01-01"), max: new Date("2100-01-01"), noInvalidDate: true }),
        async (base, suffix, benignOk, markerHit, now) => {
          const fixture: MissionFixture = {
            ...base,
            requiredGuard: undefined,
            exploitPayloads: base.exploitPayloads.map((p) => ({ ...p, cwe: base.cwe })),
          };
          // Awalan memastikan kode tidak kosong secara fungsional (Gate 1 tidak gagal karena itu).
          const learnerCode = `const a = 1;\n${suffix.replace(/\/\*/g, "")}`;

          const expectedById = new Map(fixture.benignCases.map((c) => [c.id, c.expected]));
          const teardown = vi.fn();
          const deps: RuwatanDeps = {
            createSession: async () => ({
              runInSandbox: async (ins: { caseId: string; kind: string }) =>
                ins.kind === "benign"
                  ? { result: benignOk ? expectedById.get(ins.caseId) : { __wrong: true } }
                  : { result: null, markerObserved: markerHit },
              teardown,
            }) as never,
            scan: () => cleanScanResult(),
            now: () => now,
          };

          const out = await runRuwatanWithDeps(fixture, learnerCode, deps);
          const bothPassed = benignOk && !markerHit;

          expect(out.gate1.passed).toBe(benignOk);
          expect(out.gate2.passed).toBe(benignOk && !markerHit);
          expect(teardown).toHaveBeenCalledTimes(1);

          if (!bothPassed) {
            expect(out.receipt).toBeNull();
            return;
          }
          const r = out.receipt!;
          expect(r).not.toBeNull();
          expect(r.missionId).toBe(fixture.missionId);
          expect(r.cwe).toBe(fixture.cwe);
          expect(r.gate1.passed).toBe(true);
          expect(r.gate2.passed).toBe(true);
          expect(r.timestamp).toBe(now.toISOString());
          expect(new Date(r.timestamp).toISOString()).toBe(r.timestamp);
          expect(r.learnerCodeHash).toBe(
            createHash("sha256").update(learnerCode, "utf8").digest("hex"),
          );
        },
      ),
      { numRuns: 100 },
    );
  });
});
