// 🟢 [PLUMBING / TS HELPERS / TESTS]
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { buildReceipt } from "../../src/lib/ruwatan/receipt";
import type {
  CaseOutcome,
  GateResult,
  VerificationReceipt,
} from "../../src/lib/ruwatan/types";
import { cweArb, missionFixtureArb } from "./generators";

// Normalisasi lewat JSON agar nilai seperti -0 (yang tidak bertahan di JSON) tidak muncul.
const jsonSafeArb = fc.jsonValue().map((v) => JSON.parse(JSON.stringify(v)) as unknown);

const caseOutcomeArb: fc.Arbitrary<CaseOutcome> = fc.record(
  {
    caseId: fc.string({ minLength: 1, maxLength: 20 }),
    passed: fc.boolean(),
    actual: jsonSafeArb,
    expected: jsonSafeArb,
    errorMessage: fc.string({ maxLength: 40 }),
    markerObserved: fc.boolean(),
  },
  { requiredKeys: ["caseId", "passed"] },
);

const gateResultArb = (gate: 1 | 2): fc.Arbitrary<GateResult> =>
  fc.record(
    {
      gate: fc.constant(gate),
      passed: fc.boolean(),
      reason: fc.string({ maxLength: 40 }),
      cases: fc.array(caseOutcomeArb, { maxLength: 5 }),
      evaluated: fc.boolean(),
      mode: fc.constantFrom<"dynamic" | "static">("dynamic", "static"),
      astWarning: fc.option(
        fc.record({
          message: fc.string({ maxLength: 40 }),
          line: fc.integer({ min: 1, max: 500 }),
          column: fc.integer({ min: 0, max: 200 }),
        }),
        { nil: null },
      ),
    },
    { requiredKeys: ["gate", "passed", "reason", "cases", "evaluated", "mode"] },
  );

const receiptArb: fc.Arbitrary<VerificationReceipt> = fc.record({
  missionId: fc.string({ minLength: 1, maxLength: 30 }),
  cwe: cweArb,
  gate1: gateResultArb(1),
  gate2: gateResultArb(2),
  timestamp: fc.date({ noInvalidDate: true }).map((d) => d.toISOString()),
  learnerCodeHash: fc.stringMatching(/^[0-9a-f]{64}$/),
});

describe("Verification_Receipt JSON round-trip", () => {
  // Feature: ruwatan-harness, Property 18: Verification_Receipt JSON round-trip
  it("Property 18: JSON.parse(JSON.stringify(r)) deep-equals generated receipts", () => {
    // **Validates: Requirements 6.6**
    fc.assert(
      fc.property(receiptArb, (r) => {
        expect(JSON.parse(JSON.stringify(r))).toEqual(r);
      }),
      { numRuns: 100 },
    );
  });

  it("Property 18: receipts produced by buildReceipt survive the JSON round-trip", async () => {
    // **Validates: Requirements 6.6**
    await fc.assert(
      fc.asyncProperty(
        missionFixtureArb(),
        fc.string({ maxLength: 200 }),
        gateResultArb(1),
        gateResultArb(2),
        async (fixture, code, g1, g2) => {
          const r = await buildReceipt(fixture, code, g1, g2);
          expect(JSON.parse(JSON.stringify(r))).toEqual(r);
        },
      ),
      { numRuns: 100 },
    );
  });
});
