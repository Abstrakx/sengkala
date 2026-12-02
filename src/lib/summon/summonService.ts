// 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
// Summon_Service: orkestrasi parse -> fetch -> filter -> score -> rank untuk
// Summon Mode. Agnostik framework: mengembalikan `{ status, body }` sehingga
// route handler (task 9.2) hanya perlu meneruskannya ke `Response.json`.
//
// 🔴 [CRITICAL - SECURITY & SANDBOX]
// Semua teks dari GitHub atau pelajar adalah data tidak tepercaya. Service ini
// hanya membacanya lewat scan() (AST statis) dan RegExp di score.ts. Tidak ada
// eval, new Function, vm, child_process, atau dynamic import (Zero Server RCE,
// Requirement 4.1, 4.2). Validasi input diulang di sini sebagai trust boundary
// karena pengecekan klien hanya kemudahan UX. Pesan error selalu disanitasi.

import { scan } from "@/lib/scanner";
import { runDemoPreset } from "./demoPresets";
import {
  fetchFileContent,
  fetchTree,
  type GitHubClientOptions,
  type GitHubError,
} from "./githubClient";
import { parseInput } from "./parseInput";
import { rankCandidates, selectFetchCandidates } from "./rank";
import { sanitizeUpstreamError } from "./sanitizeError";
import {
  classifySandboxTag,
  extensionOf,
  scoreJsLike,
  scoreOther,
} from "./score";
import { filterTree } from "./treeFilter";
import type {
  ScoredCandidateInput,
  SummonErrorKind,
  SummonErrorResponse,
  SummonSuccessResponse,
  SuspectFile,
} from "./types";

/** Permintaan ke service: salah satu dari `input` (teks pelajar) atau `presetId`. */
export interface SummonRequest {
  input?: unknown;
  presetId?: unknown;
}

/** Hasil service, siap diteruskan oleh route handler. */
export type SummonServiceResult =
  | { status: 200; body: SummonSuccessResponse }
  | { status: number; body: SummonErrorResponse };

/** Opsi injeksi untuk test (fetch palsu, token, timeout). */
export type SummonServiceOptions = GitHubClientOptions;

const STATUS_BY_ERROR: Record<SummonErrorKind, number> = {
  "invalid-url": 400,
  "oversized-input": 413,
  "not-found": 404,
  "rate-limited": 429,
  network: 502,
  // Empty state, bukan kegagalan: tetap 200 (design, Error Handling).
  "no-candidates": 200,
  "no-curses-found": 200,
};

const FIXED_MESSAGES: Partial<Record<SummonErrorKind, string>> = {
  "invalid-url": "Enter a public GitHub repository URL, a file URL, or a code snippet.",
  "oversized-input": "Input is larger than 200000 characters.",
  "no-candidates": "No scannable source files were found in this repository.",
  "no-curses-found": "No curses found in the scanned files.",
};

/** 🔴 Semua error keluar lewat sini agar `demoPresetsAvailable: true` dan pesan bersih. */
function fail(
  error: SummonErrorKind,
  message?: string,
  resetAt?: string,
): SummonServiceResult {
  const body: SummonErrorResponse = {
    error,
    message: sanitizeUpstreamError(message ?? FIXED_MESSAGES[error] ?? ""),
    demoPresetsAvailable: true,
  };
  if (resetAt) body.resetAt = resetAt;
  return { status: STATUS_BY_ERROR[error], body };
}

function failFromGitHub(err: GitHubError): SummonServiceResult {
  return fail(err.kind, err.message, err.resetAt);
}

/** Buang suspect berskor 0, lalu pilih state sukses atau `no-curses-found`. */
function finish(suspects: SuspectFile[], truncated: boolean, usedDemoPreset: boolean): SummonServiceResult {
  // rankCandidates mempertahankan skor 0, jadi periksa skor teratas di sini.
  const positive = suspects.filter((s) => s.score > 0);
  if (positive.length === 0) return fail("no-curses-found");
  return { status: 200, body: { suspects: positive, truncated, usedDemoPreset } };
}

/** Skor satu file tunggal (File_URL) dan tentukan tag-nya. */
function scoreSingle(path: string, source: string): SuspectFile {
  const tag = classifySandboxTag(path, source);
  const { score, curses } =
    tag === "LIVE_SANDBOX" ? scoreJsLike(source) : scoreOther(source, extensionOf(path));
  return { path, score, tag, curses, source };
}

/** Raw_Snippet: JS/TS bila scan() tanpa parse warning, selain itu heuristik statis. */
function scoreSnippet(code: string): SuspectFile {
  const parsesAsJs = scan(code).warning === null;
  if (parsesAsJs) {
    const { score, curses } = scoreJsLike(code);
    return { path: "snippet", score, tag: "LIVE_SANDBOX", curses, source: code };
  }
  const { score, curses } = scoreOther(code, "");
  return { path: "snippet", score, tag: "STATIC_RITUAL", curses, source: code };
}

/**
 * Jalankan Summon Mode.
 *
 * Alur: presetId (tanpa jaringan) -> validasi ulang input -> Raw_Snippet
 * (lokal) | File_URL (fetch satu file) | Repo_URL (tree -> filterTree ->
 * selectFetchCandidates -> fetch isi -> rankCandidates). Tidak pernah melempar.
 *
 * @param request `{ input }` atau `{ presetId }`
 * @param opts `fetchImpl`/`token`/`timeoutMs` untuk test
 */
export async function summonService(
  request: SummonRequest,
  opts: SummonServiceOptions = {},
): Promise<SummonServiceResult> {
  try {
    if (request.presetId !== undefined && request.presetId !== null) {
      // Preset hanya memakai data bawaan: tidak ada fetch (Requirement 5.2).
      const preset =
        typeof request.presetId === "string" ? runDemoPreset(request.presetId) : null;
      if (!preset) return fail("invalid-url");
      return finish(preset.suspects, preset.truncated, true);
    }

    if (typeof request.input !== "string") return fail("invalid-url");
    const parsed = parseInput(request.input);

    switch (parsed.kind) {
      case "invalid":
        return parsed.reason === "oversized" ? fail("oversized-input") : fail("invalid-url");

      case "raw-snippet":
        return finish([scoreSnippet(parsed.code)], false, false);

      case "file-url": {
        const res = await fetchFileContent(parsed.owner, parsed.repo, parsed.path, parsed.ref, opts);
        if (!res.ok) return failFromGitHub(res.error);
        return finish([scoreSingle(parsed.path, res.value)], false, false);
      }

      case "repo-url": {
        const tree = await fetchTree(parsed.owner, parsed.repo, opts);
        if (!tree.ok) return failFromGitHub(tree.error);

        const filtered = filterTree(tree.value.entries);
        if (filtered.length === 0) return fail("no-candidates");

        const paths = selectFetchCandidates(filtered.map((e) => e.path));
        const results = await Promise.all(
          paths.map(async (path) => ({
            path,
            res: await fetchFileContent(parsed.owner, parsed.repo, path, "HEAD", opts),
          })),
        );

        const candidates: ScoredCandidateInput[] = [];
        let firstError: GitHubError | null = null;
        for (const { path, res } of results) {
          if (res.ok) candidates.push({ path, source: res.value });
          else firstError ??= res.error;
        }
        // Semua fetch gagal: tampilkan penyebab (rate limit/jaringan), bukan "kosong".
        if (candidates.length === 0 && firstError) return failFromGitHub(firstError);
        if (candidates.length === 0) return fail("no-candidates");

        return finish(rankCandidates(candidates), tree.value.truncated, false);
      }
    }
  } catch (err) {
    // 🔴 Fallback terakhir: jangan bocorkan stack trace atau secret.
    return fail("network", sanitizeUpstreamError(err));
  }
}
