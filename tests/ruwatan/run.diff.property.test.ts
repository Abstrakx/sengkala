// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: ruwatan-harness, Property 16: Diff_View is produced with a valid marker on every line, only once both gates pass
// **Validates: Requirements 6.1, 6.3**

import { describe, expect, it, vi } from "vitest";
import fc from "fast-check";
import { runRuwatanWithDeps, type RuwatanDeps } from "@/lib/ruwatan";
import { applyDiff } from "@/lib/ruwatan/diff";
import type { MissionFixture } from "@/lib/ruwatan/types";
import type { SandboxInstruction, SandboxSession } from "@/lib/ruwatan/sandbox";
import type { ScanResult } from "@/lib/scanner/types";
import { cleanScanResult, dynamicFixtureArb, multiLineSourceArb } from "./generators";

const VALID_MARKERS = new Set(["added", "removed", "unchanged"]);

describe("Property 16: Diff_View only after both gates pass, with valid markers", () => {
  it("diff is null unless both gates pass; otherwise every line has a valid marker", async () => {
    await fc.assert(
      fc.asyncProperty(
        dynamicFixtureArb,
        multiLineSourceArb,
        fc.boolean(), // benign case mismatch (Gate 1 fails)
        fc.boolean(), // exploit marker observed (Gate 2 runtime fails)
        fc.boolean(), // scan reports matching finding (Gate 2 AST fails)
        async (baseFixture, patchBody, breakGate1, markerObserved, astFinding) => {
          const fixture: MissionFixture = {
            ...baseFixture,
            requiredGuard: undefined,
            exploitPayloads: baseFixture.exploitPayloads.map((p) => ({ ...p, cwe: baseFixture.cwe })),
          };
          // Learner code selalu fungsional (non-kosong) agar hanya skenario mock yang menentukan hasil.
          const learnerCode = `const patched = 1;\n${patchBody}`;

          const expectedById = new Map(fixture.benignCases.map((c) => [c.id, c.expected]));
          const runInSandbox = vi.fn(async (instruction: SandboxInstruction) => {
            if (instruction.kind === "benign") {
              return {
                timedOut: false,
                // Objek unik tidak pernah sama secara struktural dengan jsonValue apa pun.
                result: breakGate1 ? { __mismatch__: Symbol.for("x").description } : expectedById.get(instruction.caseId),
              };
            }
            return { timedOut: false, markerObserved };
          });
          const session: SandboxSession = {
            runToken: "token",
            frame: undefined as unknown as HTMLIFrameElement,
            runInSandbox,
            teardown: vi.fn(),
          };
          const scanResult: ScanResult = astFinding
            ? {
                graph: { nodes: [], edges: [] },
                findings: [
                  {
                    curse: fixture.curse,
                    cwe: fixture.cwe,
                    sourceNodeId: "a",
                    sinkNodeId: "b",
                    pathNodeIds: ["a", "b"],
                  },
                ],
                warning: null,
              }
            : cleanScanResult();
          const deps: RuwatanDeps = {
            createSession: async () => session,
            scan: () => scanResult,
            now: () => new Date(0),
          };

          const result = await runRuwatanWithDeps(fixture, learnerCode, deps);

          const bothPass = !breakGate1 && !markerObserved && !astFinding;
          expect(result.gate1.passed && result.gate2.passed).toBe(bothPass);

          if (!bothPass) {
            expect(result.diff).toBeNull();
            return;
          }
          expect(result.diff).not.toBeNull();
          const diff = result.diff!;
          expect(diff.length).toBeGreaterThan(0);
          for (const entry of diff) {
            expect(typeof entry.line).toBe("string");
            expect(VALID_MARKERS.has(entry.marker)).toBe(true);
          }
          // Diff merepresentasikan perubahan asli -> learnerCode (Req 6.1).
          expect(applyDiff(fixture.originalSource, diff)).toBe(learnerCode);
        },
      ),
      { numRuns: 100 },
    );
  });
});
