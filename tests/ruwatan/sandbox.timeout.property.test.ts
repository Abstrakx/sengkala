// @vitest-environment jsdom
// 🟢 [PLUMBING / TS HELPERS / TESTS]
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fc from "fast-check";
import {
  createSandboxSession,
  EXECUTION_TIMEOUT_MS,
  type SandboxSession,
} from "../../src/lib/ruwatan/sandbox";

/**
 * jsdom tidak menjalankan script di dalam srcdoc, jadi handshake "ready" disimulasikan:
 * token dibaca dari srcdoc frame lalu pesan ready dikirim dengan source = contentWindow.
 */
async function openSession(): Promise<SandboxSession> {
  const promise = createSandboxSession();
  const frame = document.querySelector("iframe") as HTMLIFrameElement;
  const token = /var TOKEN = "([0-9a-f]+)"/.exec(frame.srcdoc)![1];
  window.dispatchEvent(
    new MessageEvent("message", {
      data: { runToken: token, ready: true },
      source: frame.contentWindow as Window,
    }),
  );
  return promise;
}

describe("Sandbox Runner: timeout", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = "";
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  // Feature: ruwatan-harness, Property 4: Timeout failure is reported on the gate awaiting a response
  it("Property 4: unanswered case times out at 1500ms and the frame is removed", async () => {
    // **Validates: Requirements 2.2**
    await fc.assert(
      fc.asyncProperty(
        fc.string({ minLength: 1, maxLength: 20 }),
        fc.constantFrom("benign" as const, "exploit" as const),
        fc.string({ maxLength: 40 }),
        async (caseId, kind, instruction) => {
          const session = await openSession();
          expect(document.querySelectorAll("iframe").length).toBe(1);

          let settled = false;
          const run = session
            .runInSandbox({ caseId, kind, instruction, marker: "M" })
            .then((o) => {
              settled = true;
              return o;
            });

          // Sebelum 1500ms: belum timeout, frame masih ada.
          await vi.advanceTimersByTimeAsync(EXECUTION_TIMEOUT_MS - 1);
          expect(settled).toBe(false);
          expect(document.body.contains(session.frame)).toBe(true);

          await vi.advanceTimersByTimeAsync(1);
          const outcome = await run;
          expect(outcome.timedOut).toBe(true);
          expect(document.body.contains(session.frame)).toBe(false);
          expect(document.querySelectorAll("iframe").length).toBe(0);
        },
      ),
      { numRuns: 100 },
    );
  });
});
