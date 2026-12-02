// @vitest-environment jsdom
// 🟢 [PLUMBING / TS HELPERS / TESTS]
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createSandboxSession,
  EXECUTION_TIMEOUT_MS,
  type SandboxSession,
} from "../../src/lib/ruwatan/sandbox";

/** jsdom tidak menjalankan srcdoc, jadi handshake "ready" disimulasikan dari token di srcdoc. */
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

describe("Sandbox Runner: attributes and messaging", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = "";
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("uses sandbox=\"allow-scripts\" only, without allow-same-origin", async () => {
    // Requirements 1.1, 1.2
    const session = await openSession();
    const attr = session.frame.getAttribute("sandbox");
    expect(attr).toBe("allow-scripts");
    expect(attr).not.toContain("allow-same-origin");
    expect(attr!.split(/\s+/)).toEqual(["allow-scripts"]);
    session.teardown();
  });

  it("blocks network inside the frame via CSP and embeds no fetch/XHR", async () => {
    // Requirement 1.6
    const session = await openSession();
    expect(session.frame.srcdoc).toContain("default-src 'none'");
    expect(session.frame.srcdoc).not.toMatch(/\bfetch\s*\(|XMLHttpRequest/);
    session.teardown();
  });

  it("communicates via postMessage only and never calls fetch/XMLHttpRequest", async () => {
    // Requirements 1.3, 1.6
    const fetchSpy = vi.fn();
    const xhrSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    vi.stubGlobal("XMLHttpRequest", xhrSpy);

    const session = await openSession();
    const postSpy = vi.spyOn(session.frame.contentWindow as Window, "postMessage");

    const run = session.runInSandbox({
      caseId: "c1",
      kind: "benign",
      instruction: "return fetch('/x') && new XMLHttpRequest();",
    });
    expect(postSpy).toHaveBeenCalledTimes(1);
    const [payload, target] = postSpy.mock.calls[0] as unknown as [Record<string, unknown>, string];
    expect(payload).toMatchObject({ runToken: session.runToken, caseId: "c1", kind: "benign" });
    expect(target).toBe("*");

    // Learner code hanya dikirim sebagai string pesan, tidak dijalankan di host.
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(xhrSpy).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(EXECUTION_TIMEOUT_MS);
    expect((await run).timedOut).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(xhrSpy).not.toHaveBeenCalled();
  });

  it("starts a 1500 ms timer when a case starts", async () => {
    // Requirement 2.1
    expect(EXECUTION_TIMEOUT_MS).toBe(1500);
    const session = await openSession();
    const timerSpy = vi.spyOn(globalThis, "setTimeout");

    const run = session.runInSandbox({ caseId: "c2", kind: "exploit", instruction: "return 1;", marker: "M" });
    const call = timerSpy.mock.calls.find((c) => c[1] === 1500);
    expect(call).toBeDefined();

    await vi.advanceTimersByTimeAsync(1500);
    expect((await run).timedOut).toBe(true);
  });
});

/** Hapus komentar blok dan baris agar penyebutan "eval" di dokumentasi tidak dianggap pemakaian. */
function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n")
    .map((line) => line.replace(/(^|[^:'"`\\])\/\/.*$/, "$1"))
    .join("\n");
}

describe("Harness source-level safety", () => {
  const dir = join(__dirname, "..", "..", "src", "lib", "ruwatan");
  const files = readdirSync(dir).filter((f) => f.endsWith(".ts") && !/\.test\.ts$/.test(f));

  it("finds harness modules to inspect", () => {
    expect(files).toContain("sandbox.ts");
  });

  it.each(files)("%s has no eval, new Function, or vm usage", (file) => {
    // Requirement 5.8
    const code = stripComments(readFileSync(join(dir, file), "utf8"));
    expect(code).not.toMatch(/\beval\s*\(/);
    expect(code).not.toMatch(/\bnew\s+Function\b/);
    expect(code).not.toMatch(/\bFunction\s*\(/);
    expect(code).not.toMatch(/\bvm\b/);
    expect(code).not.toMatch(/from\s+['"](?:node:)?vm['"]|require\(\s*['"](?:node:)?vm['"]\s*\)/);
  });
});
