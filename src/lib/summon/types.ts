// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Tipe bersama untuk Summon Mode (Input_Parser, GitHub_Client, Tree_Filter,
// ranker, /api/summon). Hanya tipe: tidak ada logika runtime di modul ini.

/** Hasil parse URL repo publik, mis. https://github.com/{owner}/{repo}. */
export interface ParsedRepoUrl {
  kind: 'repo-url';
  owner: string;
  repo: string;
}

/** Hasil parse URL satu file, mis. https://github.com/{owner}/{repo}/blob/{ref}/{path}. */
export interface ParsedFileUrl {
  kind: 'file-url';
  owner: string;
  repo: string;
  ref: string;
  path: string;
}

/** Potongan kode mentah yang ditempel pelajar. */
export interface ParsedRawSnippet {
  kind: 'raw-snippet';
  code: string;
}

/** Input ditolak sebelum request jaringan apa pun. */
export interface ParsedInvalid {
  kind: 'invalid';
  reason: 'empty' | 'bad-host' | 'missing-owner-or-repo' | 'oversized';
}

/** Gabungan semua varian hasil `parseInput`. */
export type ParsedInput = ParsedRepoUrl | ParsedFileUrl | ParsedRawSnippet | ParsedInvalid;

/** Diskriminator `ParsedInput`. */
export type ParsedInputKind = ParsedInput['kind'];

/**
 * 🔴 [CRITICAL - SECURITY & SANDBOX]
 * `LIVE_SANDBOX`: JS/TS/jQuery, hanya boleh dieksekusi di iframe sandbox sisi klien
 * lewat Ruwatan_Harness. `STATIC_RITUAL`: bahasa lain, hanya analisis statis,
 * tidak pernah dijalankan (Zero Server RCE Rule).
 */
export type SandboxTag = 'LIVE_SANDBOX' | 'STATIC_RITUAL';

/** Satu entri dari GitHub git tree API (disaring oleh Tree_Filter). */
export interface GitTreeEntry {
  path: string;
  type: 'blob' | 'tree';
  size?: number;
}

/** Input ranker: file kandidat beserta teks sumbernya. */
export interface ScoredCandidateInput {
  path: string;
  source: string;
}

/**
 * 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
 * File mencurigakan hasil ranking Top 3. `curses` berisi nilai CurseKind untuk
 * JS/TS, atau label heuristik untuk bahasa lain. `source` adalah data tidak
 * tepercaya: jangan render dengan dangerouslySetInnerHTML.
 */
export interface SuspectFile {
  path: string;
  score: number;
  tag: SandboxTag;
  curses: string[];
  source: string;
}

/** Respons sukses /api/summon. */
export interface SummonSuccessResponse {
  /** Panjang 0 sampai 3. */
  suspects: SuspectFile[];
  /** True jika GitHub memotong tree (Requirement 2.5). */
  truncated: boolean;
  usedDemoPreset: boolean;
}

/** Jenis error /api/summon. */
export type SummonErrorKind =
  | 'invalid-url'
  | 'oversized-input'
  | 'not-found'
  | 'rate-limited'
  | 'network'
  | 'no-candidates'
  | 'no-curses-found';

/**
 * Respons error /api/summon.
 * 🔴 `message` wajib disanitasi: tanpa token, API key, atau stack trace upstream.
 */
export interface SummonErrorResponse {
  error: SummonErrorKind;
  message: string;
  /** Hanya untuk `rate-limited`, bila GitHub menyediakan reset time. */
  resetAt?: string;
  /** Selalu true agar UI menawarkan Demo_Preset (Requirement 5.4). */
  demoPresetsAvailable: true;
}

/** Fixture offline bawaan yang melewati pipeline scoring/ranking yang sama. */
export interface DemoPreset {
  id: 'preset-a' | 'preset-b';
  label: string;
  tree: GitTreeEntry[];
  /** path -> teks sumber. */
  files: Record<string, string>;
}
