// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: summon-mode, Property 17: Error and Empty states preserve the last submission
// Validates: Requirements 9.4
// Reducer murni, tidak perlu DOM.

import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  createSubmissionState,
  submissionReducer,
  type SubmissionState,
  type SummonOutcome,
} from "@/lib/summon/submissionReducer";
import type { SummonErrorKind } from "@/lib/summon/types";

const ERROR_KINDS: SummonErrorKind[] = [
  "invalid-url",
  "oversized-input",
  "not-found",
  "rate-limited",
  "network",
  "no-candidates",
  "no-curses-found",
];

const inputArb = fc.oneof(
  fc.string(),
  fc.constant(""),
  fc.stringMatching(/^[ \t\r\n]{0,20}$/),
  fc.constant("a".repeat(200_001)),
  fc.constantFrom(
    "https://github.com/acme/app",
    "https://github.com/acme/app/blob/main/src/x.php",
    "https://github.com/acme",
    "const x = document.location.hash; el.innerHTML = x;",
  ),
);

const outcomeArb: fc.Arbitrary<SummonOutcome> = fc.oneof(
  fc.constant<SummonOutcome>({ type: "unreadable" }),
  fc.constant<SummonOutcome>({
    type: "success",
    response: { suspects: [], truncated: false, usedDemoPreset: false },
  }),
  fc
    .tuple(fc.constantFrom(...ERROR_KINDS), fc.option(fc.constant("2026-01-01T00:00:00Z"), { nil: undefined }))
    .map(([error, resetAt]): SummonOutcome => ({
      type: "error",
      error: resetAt ? { error, message: "x", demoPresetsAvailable: true, resetAt } : { error, message: "x", demoPresetsAvailable: true },
    })),
);

describe("Property 17: Error and Empty states preserve the last submission", () => {
  it("input equals the submitted string after Empty/Error (client validation or server outcome)", () => {
    fc.assert(
      fc.property(inputArb, outcomeArb, (input, outcome) => {
        let state: SubmissionState = createSubmissionState();
        state = submissionReducer(state, { type: "edit", input });
        state = submissionReducer(state, { type: "submit" });
        // Ditolak langsung di klien, atau loading lalu diselesaikan respons server.
        if (state.phase.name === "loading") {
          state = submissionReducer(state, { type: "resolved", seq: state.seq, outcome });
        }
        expect(["empty", "error"]).toContain(state.phase.name);
        expect(state.input).toBe(input);
      }),
      { numRuns: 200 },
    );
  });

  it("input stays intact after retry that ends in Empty/Error", () => {
    fc.assert(
      fc.property(inputArb, outcomeArb, (input, outcome) => {
        let state = submissionReducer(createSubmissionState(input), { type: "submit" });
        if (state.phase.name === "loading") {
          state = submissionReducer(state, { type: "resolved", seq: state.seq, outcome });
        }
        state = submissionReducer(state, { type: "retry" });
        if (state.phase.name === "loading") {
          state = submissionReducer(state, { type: "resolved", seq: state.seq, outcome });
        }
        expect(["empty", "error"]).toContain(state.phase.name);
        expect(state.input).toBe(input);
      }),
      { numRuns: 100 },
    );
  });
});
