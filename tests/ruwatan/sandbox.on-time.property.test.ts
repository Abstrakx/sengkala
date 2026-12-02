// @vitest-environment jsdom
// 🟢 [PLUMBING / TS HELPERS / TESTS]
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fc from "fast-check";
import {
  createSandboxSession,
  EXECUTION_TIMEOUT_MS,
  type SandboxSession,
} from "../../src/lib/ruwatan/sandbox";

/** Handshake "ready" disimulasikan karena jsdom tidak menjalankan script srcdoc. */
async function openSession(): Promise<{ session: SandboxSession; token: string }> {
  const promise = createSandboxSession();
  const frame = document.querySelector("iframe") as HTMLIFrameElement;
  const token = /var TOKEN = "([0-9a-f]+)"/.exec(frame.srcdoc)![1];
  window.dispatchEvent(
    new MessageEvent("message", {
      data: { runToken: token, ready: true },
      source: frame.contentWindow as Window,
    }),
  );
  return { session: await promise, token };
}

describe("Sandbox Runner: on-time response", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = "";
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  // Feature: ruwatan-harness, Property 5: An on-time response cancels the timeout
  it("Property 5: response before 1500ms yields timedOut false and later time causes no change", async () => {
    // **Validates: Requirements 2.3**
    await fc.assert(
      fc.asyncProperty(
        fc.string({ minLength: 1, maxLength: 20 }),
        fc.integer({ min: 0, max: EXECUTION_TIMEOUT_MS - 1 }),
        fc.jsonValue(),
        async (caseId, delay, payload) => {
          const { session, token } = await openSession();
          const run = session.runInSandbox({ caseId, kind: "benign", instruction: "return 1;" });

          await vi.advanceTimersByTimeAsync(delay);
          window.dispatchEvent(
            new MessageEvent("message", {
              data: { runToken: token, caseId, result: payload },
              source: session.frame.contentWindow as Window,
            }),
          );
          const outcome = await run;
          expect(outcome.timedOut).toBe(false);
          expect(outcome.result).toEqual(payload);
          expect(outcome.errorMessage).toBeUndefined();

          // Melewati 1500ms tidak boleh mengubah apa pun: frame tetap ada, hasil tetap sama.
          await vi.advanceTimersByTimeAsync(EXECUTION_TIMEOUT_MS * 2);
          expect(outcome.timedOut).toBe(false);
          expect(document.body.contains(session.frame)).toBe(true);
          expect(vi.getTimerCount()).toBe(0);

          session.teardown();
        },
      ),
      { numRuns: 100 },
    );
  });
});
