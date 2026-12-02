// 🟢 [PLUMBING / TS HELPERS / TESTS]
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { createSandboxSession } from "../../src/lib/ruwatan/sandbox";

/** Pesan sintetis yang dikirim ke window induk seolah-olah berasal dari frame sandbox. */
interface Injected {
  runToken: unknown;
  withToken: boolean;
  result: number;
}

const wrongTokenArb = fc.oneof(
  fc.string(),
  fc.stringMatching(/^[0-9a-f]{32}$/),
  fc.constant(""),
  fc.constant(null),
  fc.constant(undefined),
  fc.integer(),
);

/**
 * jsdom tidak mengeksekusi script di iframe srcdoc bersandbox, sehingga sinyal `ready`
 * dari frame disimulasikan: token dibaca dari srcdoc, lalu dikirim dengan source =
 * contentWindow frame asli. Seluruh logika filter di sandbox.ts tetap kode produksi.
 */
async function createSessionWithSimulatedFrame() {
  const pendingSession = createSandboxSession();
  const frames = document.body.querySelectorAll("iframe");
  const frame = frames[frames.length - 1] as HTMLIFrameElement;
  const token = /var TOKEN = "([0-9a-f]+)"/.exec(frame.srcdoc)?.[1];
  window.dispatchEvent(
    new MessageEvent("message", { source: frame.contentWindow, data: { runToken: token, ready: true } }),
  );
  return pendingSession;
}

describe("Sandbox Runner: run-token filtering", () => {
  // Feature: ruwatan-harness, Property 22: Only the message carrying the current run token can determine a gate outcome
  it("Property 22: only the message with the current run token settles the case", async () => {
    // **Validates: Requirements 8.2, 8.3**
    await fc.assert(
      fc.asyncProperty(
        fc.array(wrongTokenArb, { maxLength: 6 }),
        fc.integer({ min: 0, max: 6 }),
        fc.integer({ min: 1000, max: 9999 }),
        async (wrongTokens, insertAt, genuineResult) => {
          const session = await createSessionWithSimulatedFrame();
          try {
            const source = session.frame.contentWindow;
            expect(source).toBeTruthy();

            // Beberapa pesan memakai token salah; tepat satu memakai token aktif.
            const messages: Injected[] = wrongTokens
              .filter((t) => t !== session.runToken)
              .map((t, i) => ({ runToken: t, withToken: false, result: -1 - i }));
            messages.splice(Math.min(insertAt, messages.length), 0, {
              runToken: session.runToken,
              withToken: true,
              result: genuineResult,
            });

            const caseId = "case-p22";
            // Instruksi frame mengembalikan nilai berbeda agar balasan frame asli tidak
            // bisa disalahartikan sebagai pesan sintetis bertoken.
            const run = session.runInSandbox({ caseId, kind: "benign", instruction: "return 'real-frame-reply';" });

            let settled = false;
            void run.then(() => {
              settled = true;
            });

            for (const m of messages) {
              window.dispatchEvent(
                new MessageEvent("message", {
                  source,
                  data: { runToken: m.runToken, caseId, result: m.result },
                }),
              );
              await Promise.resolve();
              // Selama pesan bertoken aktif belum dikirim, outcome tidak boleh terbentuk.
              if (!m.withToken) expect(settled).toBe(false);
              else break;
            }

            const outcome = await run;
            expect(outcome.timedOut).toBe(false);
            expect(outcome.errorMessage).toBeUndefined();
            expect(outcome.result).toBe(genuineResult);
          } finally {
            session.teardown();
          }
        },
      ),
      { numRuns: 100 },
    );
  }, 120_000);
});
