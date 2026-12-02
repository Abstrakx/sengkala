// 🟢 [PLUMBING / TS HELPERS / TESTS]
import { afterEach, describe, expect, it } from "vitest";
import fc from "fast-check";
import { createSandboxSession, type SandboxSession } from "../../src/lib/ruwatan/sandbox";

/**
 * jsdom tidak menjalankan skrip di dalam iframe srcdoc, sehingga pesan `ready` dari frame
 * tidak pernah datang. Helper ini meniru frame: begitu iframe dipasang ke DOM, ia mengirim
 * pesan `ready` dengan runToken yang dibaca dari srcdoc, dengan source = contentWindow frame
 * (jalur yang sama yang divalidasi listener produksi).
 */
function installFrameReadySimulator(): () => void {
  const original = document.body.appendChild.bind(document.body);
  document.body.appendChild = (<T extends Node>(node: T): T => {
    const result = original(node);
    if (node instanceof HTMLIFrameElement) {
      const token = /var TOKEN = "([0-9a-f]+)"/.exec(node.srcdoc)?.[1];
      queueMicrotask(() => {
        window.dispatchEvent(
          new MessageEvent("message", {
            data: { runToken: token, ready: true },
            source: node.contentWindow,
          }),
        );
      });
    }
    return result;
  }) as typeof document.body.appendChild;
  return () => {
    document.body.appendChild = original;
  };
}

describe("Sandbox Runner: fresh frame and token per run", () => {
  const sessions: SandboxSession[] = [];
  let restore: (() => void) | null = null;

  afterEach(() => {
    for (const s of sessions.splice(0)) s.teardown();
    restore?.();
    restore = null;
  });

  // Feature: ruwatan-harness, Property 3: Each run gets a fresh, distinct Sandbox_Frame and run token
  it("Property 3: no two consecutive runs share a frame element or run token", async () => {
    // **Validates: Requirements 1.7**
    restore = installFrameReadySimulator();
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 2, max: 6 }), async (runs) => {
        const created: SandboxSession[] = [];
        for (let i = 0; i < runs; i++) {
          const session = await createSandboxSession();
          created.push(session);
          sessions.push(session);
          // Run sebelumnya sudah di-teardown, seperti runRuwatan() yang membersihkan tiap run.
          if (i % 2 === 0) session.teardown();
        }
        const frames = new Set(created.map((s) => s.frame));
        const tokens = new Set(created.map((s) => s.runToken));
        expect(frames.size).toBe(runs);
        expect(tokens.size).toBe(runs);
        for (const s of created) s.teardown();
      }),
      { numRuns: 100 },
    );
    // Membuat hingga 600 iframe jsdom melebihi timeout bawaan 5000ms, jadi diberi batas lebih longgar.
  }, 60_000);
});
