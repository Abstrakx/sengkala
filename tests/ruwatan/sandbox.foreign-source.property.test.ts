// 🟢 [PLUMBING / TS HELPERS / TESTS]
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fc from "fast-check";
import { createSandboxSession, type SandboxSession } from "../../src/lib/ruwatan/sandbox";

/**
 * jsdom tidak menjalankan script di srcdoc, jadi sinyal `ready` dari frame dipalsukan:
 * setelah iframe ditempel, test mengirim MessageEvent dengan source = frame.contentWindow.
 */
function mockFrameReady(): void {
  const original = document.body.appendChild.bind(document.body);
  vi.spyOn(document.body, "appendChild").mockImplementation(((node: Node) => {
    const result = original(node);
    if (node instanceof HTMLIFrameElement) {
      const token = /var TOKEN = "([0-9a-f]+)"/.exec(node.srcdoc)?.[1];
      queueMicrotask(() => postFromFrame(node, { runToken: token, ready: true }));
    }
    return result;
  }) as typeof document.body.appendChild);
}

function postFromFrame(frame: HTMLIFrameElement, data: unknown): void {
  window.dispatchEvent(new MessageEvent("message", { data, source: frame.contentWindow }));
}

// Pembawa pesan dengan source asing: window sendiri, null, atau contentWindow iframe lain.
const sourceKindArb = fc.constantFrom("self", "null", "otherFrame");

// Payload apa pun, termasuk yang meniru balasan sah (runToken benar + caseId yang sedang pending).
const payloadArb = (token: string, caseId: string): fc.Arbitrary<unknown> =>
  fc.oneof(
    fc.constant({ runToken: token, caseId, result: "forged" }),
    fc.constant({ runToken: token, caseId, error: "forged-error" }),
    fc.constant({ runToken: token, caseId, result: 1, markerObserved: true }),
    fc.constant({ runToken: token, ready: true }),
    fc.jsonValue(),
    fc.constant(null),
    fc.string(),
  );

describe("Sandbox Runner: foreign-source messages", () => {
  const sessions: SandboxSession[] = [];

  beforeEach(() => {
    mockFrameReady();
  });

  afterEach(() => {
    sessions.splice(0).forEach((s) => s.teardown());
    vi.restoreAllMocks();
  });

  // Feature: ruwatan-harness, Property 1: Foreign-source messages are discarded
  it("Property 1: messages not from the Sandbox_Frame contentWindow never change the outcome", async () => {
    // **Validates: Requirements 1.4**
    await fc.assert(
      fc.asyncProperty(
        fc.string({ minLength: 1, maxLength: 12 }),
        fc.array(fc.tuple(sourceKindArb, fc.nat(1000)), { minLength: 1, maxLength: 8 }),
        async (caseId, foreign) => {
          const session = await createSandboxSession();
          sessions.push(session);
          const other = document.createElement("iframe");
          document.body.appendChild(other);

          try {
            let settled = false;
            const run = session.runInSandbox({ caseId, kind: "benign", instruction: "return 1;" });
            void run.then(() => {
              settled = true;
            });

            for (const [kind, seed] of foreign) {
              const source =
                kind === "self" ? window : kind === "null" ? null : other.contentWindow;
              const [data] = fc.sample(payloadArb(session.runToken, caseId), { seed, numRuns: 1 });
              window.dispatchEvent(new MessageEvent("message", { data, source }));
            }
            await Promise.resolve();
            await new Promise((r) => setTimeout(r, 0));

            // Pesan asing tidak boleh menyelesaikan case maupun membuang frame.
            expect(settled).toBe(false);
            expect(document.body.contains(session.frame)).toBe(true);

            // Balasan sah dari frame sendiri tetap diterima dan menjadi satu-satunya hasil.
            postFromFrame(session.frame, { runToken: session.runToken, caseId, result: "genuine" });
            const outcome = await run;
            expect(outcome).toEqual({ timedOut: false, result: "genuine", markerObserved: undefined });
          } finally {
            other.remove();
            session.teardown();
          }
        },
      ),
      { numRuns: 100 },
    );
    // 100 iterasi membuat iframe jsdom; batas bawaan 5000ms terlalu ketat saat suite paralel.
  }, 60_000);
});
