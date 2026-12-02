// 🟢 [PLUMBING / TS HELPERS / TESTS]
import { afterEach, describe, expect, it, vi } from "vitest";
import fc from "fast-check";
import { createSandboxSession, EXECUTION_TIMEOUT_MS } from "../../src/lib/ruwatan/sandbox";

/**
 * jsdom tidak mengeksekusi script di dalam iframe srcdoc, jadi sisi frame disimulasikan:
 * token dibaca dari srcdoc, lalu pesan "ready"/balasan dikirim ke window induk dengan
 * `source` = contentWindow frame (sama seperti yang dilakukan frame asli).
 */
function postFromFrame(frame: HTMLIFrameElement, data: Record<string, unknown>): void {
  const token = /var TOKEN = "([0-9a-f]+)"/.exec(frame.srcdoc)?.[1] ?? "";
  window.dispatchEvent(
    new MessageEvent("message", {
      data: { runToken: token, ...data },
      source: frame.contentWindow as MessageEventSource,
    }),
  );
}

async function openSession() {
  const before = new Set(document.querySelectorAll("iframe"));
  const pendingSession = createSandboxSession();
  const frame = [...document.querySelectorAll("iframe")].find((f) => !before.has(f))!;
  postFromFrame(frame, { ready: true });
  const session = await pendingSession;
  return { session, frame };
}

type Outcome = "success" | "timeout" | "error";

describe("Sandbox Runner: frame removal", () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  // Feature: ruwatan-harness, Property 2: Sandbox_Frame is always removed after a run
  it("Property 2: frame is absent from the document after teardown for success, timeout, and error outcomes", async () => {
    // **Validates: Requirements 1.5**
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom<Outcome>("success", "timeout", "error"),
        fc.string({ minLength: 1, maxLength: 20 }),
        fc.string({ maxLength: 40 }),
        fc.boolean(),
        async (outcome, caseId, payload, callTeardown) => {
          vi.useFakeTimers();
          const { session, frame } = await openSession();
          expect(document.body.contains(frame)).toBe(true);

          const run = session.runInSandbox({ caseId, kind: "benign", instruction: "return 1;" });
          if (outcome === "success") {
            postFromFrame(frame, { caseId, result: payload });
          } else if (outcome === "error") {
            postFromFrame(frame, { caseId, error: payload });
          } else {
            vi.advanceTimersByTime(EXECUTION_TIMEOUT_MS);
          }
          const result = await run;

          if (outcome === "success") expect(result.timedOut).toBe(false);
          if (outcome === "timeout") expect(result.timedOut).toBe(true);
          if (outcome === "error") expect(result.errorMessage).toBe(payload);

          // Harness selesai: teardown idempoten (pada timeout sandbox sudah membuang frame sendiri).
          if (callTeardown || outcome !== "timeout") session.teardown();

          expect(frame.isConnected).toBe(false);
          expect(document.contains(frame)).toBe(false);
          expect(document.querySelectorAll("iframe").length).toBe(0);
          vi.useRealTimers();
        },
      ),
      { numRuns: 100 },
    );
  });
});
