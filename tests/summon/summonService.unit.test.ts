// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Unit test summonService dengan fetch palsu (tanpa jaringan GitHub live).
// Validates: Requirements 1.6, 2.5, 3.8, 3.10, 3.11, 3.12

import { describe, expect, it, vi } from "vitest";
import { summonService } from "@/lib/summon/summonService";
import type { SummonErrorResponse, SummonSuccessResponse } from "@/lib/summon/types";

/** Narrow body ke respons sukses; gagal keras bila ternyata error (assertion tidak melemah). */
function success(body: SummonSuccessResponse | SummonErrorResponse): SummonSuccessResponse {
  if (!("suspects" in body)) throw new Error(`expected success body, got error: ${body.error}`);
  return body;
}

const b64 = (text: string) => Buffer.from(text, "utf8").toString("base64");

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** Fetch palsu: `/git/trees/` -> tree, `/contents/{path}` -> file dari map. */
function makeFetch(opts: {
  tree?: Array<{ path: string; type: "blob" | "tree"; size?: number }>;
  truncated?: boolean;
  files?: Record<string, string>;
}) {
  const calls: string[] = [];
  const impl = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    if (url.includes("/git/trees/")) {
      return json({ tree: opts.tree ?? [], truncated: opts.truncated ?? false });
    }
    const m = url.match(/\/contents\/([^?]+)/);
    const path = m ? decodeURIComponent(m[1]) : "";
    const content = opts.files?.[path];
    if (content === undefined) return json({ message: "Not Found" }, 404);
    return json({ content: b64(content), encoding: "base64" });
  });
  return { impl: impl as unknown as typeof fetch, calls, spy: impl };
}

const EVIL_PHP = `<?php\n$x = $_GET['c'];\neval($x);\nsystem($x);\n`;
const BROKEN_JS = "function (((( {{ ;;; =>";

describe("summonService", () => {
  it("File_URL fetches exactly one file and no tree (Req 1.6)", async () => {
    const f = makeFetch({ files: { "src/evil.php": EVIL_PHP } });
    const res = await summonService(
      { input: "https://github.com/acme/app/blob/main/src/evil.php" },
      { fetchImpl: f.impl, token: "" },
    );
    expect(f.spy).toHaveBeenCalledTimes(1);
    expect(f.calls[0]).toContain("/contents/src/evil.php");
    expect(f.calls.some((u) => u.includes("/git/trees/"))).toBe(false);
    expect(res.status).toBe(200);
    if (res.status === 200) {
      const { suspects } = success(res.body);
      expect(suspects).toHaveLength(1);
      expect(suspects[0].path).toBe("src/evil.php");
      expect(suspects[0].tag).toBe("STATIC_RITUAL");
      expect(suspects[0].score).toBeGreaterThan(0);
    }
  });

  it("returns no-candidates (200) when the tree has no scannable files (Req 3.8)", async () => {
    const f = makeFetch({
      tree: [
        { path: "node_modules/x/index.js", type: "blob", size: 10 },
        { path: "package-lock.json", type: "blob", size: 10 },
        { path: "logo.png", type: "blob", size: 10 },
        { path: "src", type: "tree" },
      ],
    });
    const res = await summonService(
      { input: "https://github.com/acme/app" },
      { fetchImpl: f.impl, token: "" },
    );
    expect(res.status).toBe(200);
    expect((res.body as { error?: string }).error).toBe("no-candidates");
    expect(f.calls.every((u) => u.includes("/git/trees/"))).toBe(true);
  });

  it("returns no-curses-found (200) when every file scores 0 (Req 3.10)", async () => {
    const f = makeFetch({
      tree: [{ path: "src/ok.php", type: "blob", size: 20 }],
      files: { "src/ok.php": "<?php echo 'hello';" },
    });
    const res = await summonService(
      { input: "https://github.com/acme/app" },
      { fetchImpl: f.impl, token: "" },
    );
    expect(res.status).toBe(200);
    expect((res.body as { error?: string }).error).toBe("no-curses-found");
  });

  it("scores parse-warning files 0 and keeps ranking the others (Req 3.12)", async () => {
    const f = makeFetch({
      tree: [
        { path: "src/broken.js", type: "blob", size: 30 },
        { path: "src/evil.php", type: "blob", size: 60 },
      ],
      files: { "src/broken.js": BROKEN_JS, "src/evil.php": EVIL_PHP },
    });
    const res = await summonService(
      { input: "https://github.com/acme/app" },
      { fetchImpl: f.impl, token: "" },
    );
    expect(res.status).toBe(200);
    if (res.status === 200) {
      const { suspects } = success(res.body);
      const paths = suspects.map((s) => s.path);
      expect(paths).toContain("src/evil.php");
      expect(suspects.every((s) => s.score > 0)).toBe(true);
      expect(paths).not.toContain("src/broken.js");
    }
  });

  it("a lone parse-warning file yields no-curses-found, not a failure (Req 3.12)", async () => {
    const f = makeFetch({
      tree: [{ path: "src/broken.js", type: "blob", size: 30 }],
      files: { "src/broken.js": BROKEN_JS },
    });
    const res = await summonService(
      { input: "https://github.com/acme/app" },
      { fetchImpl: f.impl, token: "" },
    );
    expect(res.status).toBe(200);
    expect((res.body as { error?: string }).error).toBe("no-curses-found");
  });

  it("rejects oversized snippets with 413 before any fetch (Req 3.11)", async () => {
    const f = makeFetch({});
    const res = await summonService(
      { input: "a".repeat(200_001) },
      { fetchImpl: f.impl, token: "" },
    );
    expect(res.status).toBe(413);
    expect((res.body as { error?: string }).error).toBe("oversized-input");
    expect(f.spy).not.toHaveBeenCalled();
  });

  it("forwards GitHub tree truncation as truncated: true (Req 2.5)", async () => {
    const f = makeFetch({
      tree: [{ path: "src/evil.php", type: "blob", size: 60 }],
      truncated: true,
      files: { "src/evil.php": EVIL_PHP },
    });
    const res = await summonService(
      { input: "https://github.com/acme/app" },
      { fetchImpl: f.impl, token: "" },
    );
    expect(res.status).toBe(200);
    if (res.status === 200) expect(success(res.body).truncated).toBe(true);
  });

  it("reports truncated: false when the tree is complete (Req 2.5)", async () => {
    const f = makeFetch({
      tree: [{ path: "src/evil.php", type: "blob", size: 60 }],
      files: { "src/evil.php": EVIL_PHP },
    });
    const res = await summonService(
      { input: "https://github.com/acme/app" },
      { fetchImpl: f.impl, token: "" },
    );
    if (res.status === 200) expect(success(res.body).truncated).toBe(false);
    else throw new Error("expected 200");
  });
});
