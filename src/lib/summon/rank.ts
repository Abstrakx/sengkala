// 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
// Ranker Summon Mode: memilih path yang layak di-fetch (maks 20) dan meranking
// Top 3 Suspect_File. Fungsi murni dan deterministik, tanpa I/O.
//
// 🔴 [CRITICAL - SECURITY & SANDBOX]
// `source` adalah data tidak tepercaya. Modul ini hanya menilai teks lewat
// score.ts (AST statis / RegExp) dan tidak pernah mengeksekusinya.

import { classifySandboxTag, extensionOf, scoreJsLike, scoreOther } from "./score";
import type { ScoredCandidateInput, SuspectFile } from "./types";

/** Batas hasil ranking dan jumlah file yang di-fetch (Requirement 3.1, 3.4). */
const MAX_SUSPECTS = 3;
const MAX_FETCH = 20;

/** Perbandingan code unit agar urutan path stabil lintas locale. */
function comparePath(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Menilai tiap kandidat, mengurutkan skor menurun (seri: path menaik), lalu
 * mengembalikan paling banyak 3 `SuspectFile`.
 *
 * Alur: classifySandboxTag -> scoreJsLike (LIVE_SANDBOX) atau scoreOther
 * (STATIC_RITUAL) -> sort -> slice(0, 3). Skor 0 tetap ikut diranking; pemanggil
 * (Summon_Service) memeriksa skor teratas untuk Empty state "no curses found".
 */
export function rankCandidates(files: ScoredCandidateInput[]): SuspectFile[] {
  const scored: SuspectFile[] = files.map((f) => {
    const tag = classifySandboxTag(f.path, f.source);
    const { score, curses } =
      tag === "LIVE_SANDBOX"
        ? scoreJsLike(f.source)
        : scoreOther(f.source, extensionOf(f.path));
    return { path: f.path, score, tag, curses, source: f.source };
  });
  scored.sort((a, b) => b.score - a.score || comparePath(a.path, b.path));
  return scored.slice(0, MAX_SUSPECTS);
}

/** Bobot ekstensi: bahasa server-side/JS yang sering memuat sink berbahaya lebih dulu. */
const EXT_WEIGHT: Record<string, number> = {
  php: 50, phtml: 50, py: 50, js: 50, jsx: 45, ts: 45, tsx: 45, mjs: 45, cjs: 45,
  rb: 35, java: 35, go: 30, cs: 30, jsp: 40, asp: 40, aspx: 40, pl: 30, sh: 25,
  html: 20, htm: 20, vue: 20, svelte: 20,
};

/** Kata kunci path yang biasanya dekat dengan input pengguna atau eksekusi. */
const PATH_HINTS: readonly RegExp[] = [
  /(?:^|[/_.-])(?:auth|login|admin|api|route|routes|controller|handler|upload|query|db|sql|exec|shell|search|user|session|template|render)/i,
];

/** Path pengujian, vendor, dan contoh diturunkan prioritasnya. */
const LOW_PRIORITY: RegExp =
  /(?:^|\/)(?:test|tests|__tests__|spec|docs?|examples?|vendor|dist|build|fixtures?|\.github)(?:\/|$)|\.(?:test|spec)\.\w+$/i;

function fetchPriority(path: string): number {
  let p = EXT_WEIGHT[extensionOf(path)] ?? 0;
  if (PATH_HINTS.some((re) => re.test(path))) p += 20;
  if (LOW_PRIORITY.test(path)) p -= 30;
  // Path lebih dangkal sedikit diutamakan (kode inti biasanya dekat root).
  p -= Math.min(path.split("/").length - 1, 10);
  return p;
}

/**
 * Memilih hingga 20 path untuk di-fetch, diurutkan menurut prioritas ekstensi
 * dan heuristik path. Seri diurutkan path menaik agar deterministik. Path
 * duplikat dibuang; input tidak dimutasi.
 */
export function selectFetchCandidates(paths: string[]): string[] {
  return [...new Set(paths)]
    .map((path) => ({ path, p: fetchPriority(path) }))
    .sort((a, b) => b.p - a.p || comparePath(a.path, b.path))
    .slice(0, MAX_FETCH)
    .map((x) => x.path);
}
