// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: ruwatan-harness, Property 23: Static Ritual mode never executes code and always labels results static
// **Validates: Requirements 10.1, 10.2**

import { describe, it, expect, vi, afterEach } from "vitest";
import fc from "fast-check";
import { runRuwatanWithDeps, type RuwatanDeps } from "@/lib/ruwatan";
import { scanResultArb, staticFixtureArb } from "./generators";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Property 23: Static Ritual mode never executes code and always labels results static", () => {
  it("never creates a session or iframe and labels both gates static", async () => {
    const createSpy = vi.spyOn(document, "createElement");

    await fc.assert(
      fc.asyncProperty(
        staticFixtureArb.chain((fixture) =>
          fc.tuple(
            fc.constant(fixture),
            fc.string({ maxLength: 200 }),
            scanResultArb(fc.constant(fixture.curse)),
          ),
        ),
        async ([fixture, code, { result }]) => {
          createSpy.mockClear();
          let sessionCalls = 0;
          const deps: RuwatanDeps = {
            createSession: async () => {
              sessionCalls++;
              throw new Error("createSession must not be called in static mode");
            },
            scan: () => result,
            now: () => new Date(0),
          };

          const out = await runRuwatanWithDeps(fixture, code, deps);

          expect(sessionCalls).toBe(0);
          expect(
            createSpy.mock.calls.filter(([tag]) => String(tag).toLowerCase() === "iframe"),
          ).toHaveLength(0);
          expect(document.querySelectorAll("iframe")).toHaveLength(0);
          expect(out.gate1.mode).toBe("static");
          expect(out.gate2.mode).toBe("static");
        },
      ),
      { numRuns: 100 },
    );
  });
});
