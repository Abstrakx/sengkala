// 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
// Scorer Summon Mode: Suspect_Score untuk file JS-like (didelegasikan ke scan())
// dan file non-JS (heuristik pola berbahaya), plus klasifikasi Sandbox_Tag.
//
// 🔴 [CRITICAL - SECURITY & SANDBOX]
// Semua teks yang dinilai adalah data tidak tepercaya. Modul ini hanya membaca
// teks lewat scan() (AST statis) dan RegExp. Tidak ada eval, new Function, vm,
// child_process, atau dynamic import pada teks tersebut (Zero Server RCE).

import { scan } from "@/lib/scanner";
import type { SandboxTag } from "./types";

/** Hasil scoring: skor >= 0 dan label curse/pola yang terdeteksi. */
export interface ScoreResult {
  score: number;
  curses: string[];
}

/**
 * Skor file JS/TS/jQuery dari findings `scan()`.
 *
 * Alur: scan() -> jika ada parse warning, skor 0 (Requirement 3.12) -> jika tidak,
 * skor = jumlah finding (positif hanya bila findings tidak kosong) dan `curses`
 * = nilai curse yang berbeda (distinct) dengan urutan kemunculan pertama.
 * Deteksi curse TIDAK diimplementasi ulang di sini.
 */
export function scoreJsLike(source: string): ScoreResult {
  // scan() tidak pernah melempar, tetapi tetap dijaga agar satu file buruk
  // tidak menggagalkan ranking file lain.
  let result: ReturnType<typeof scan>;
  try {
    result = scan(source);
  } catch {
    return { score: 0, curses: [] };
  }
  if (result.warning !== null) return { score: 0, curses: [] };
  if (result.findings.length === 0) return { score: 0, curses: [] };
  const curses = [...new Set(result.findings.map((f) => f.curse))];
  return { score: result.findings.length, curses };
}

interface DangerousPattern {
  label: string;
  re: RegExp;
}

// 🔴 Pola dibuat sederhana dan berbatas (tanpa nested quantifier) agar tidak
// ada risiko ReDoS pada input hingga 200 KB.
const SQL_CONCAT_PHP =
  /\b(?:select|insert|update|delete)\b[^\n;]{0,200}["']\s*\.\s*\$\w+/i;
const SQL_CONCAT_PY =
  /\b(?:select|insert|update|delete)\b[^\n;]{0,200}(?:["']\s*\+\s*\w+|["']\s*%\s*[\w(]|\bf["'][^\n"']{0,200}\{)/i;
const SQL_CONCAT_GENERIC =
  /\b(?:select|insert|update|delete)\b[^\n;]{0,200}["']\s*\+\s*\w+/i;

const PHP_PATTERNS: DangerousPattern[] = [
  { label: "eval", re: /\beval\s*\(/ },
  { label: "exec", re: /\b(?:exec|shell_exec|passthru|popen|proc_open)\s*\(/ },
  { label: "system", re: /\bsystem\s*\(/ },
  { label: "unserialize", re: /\bunserialize\s*\(/ },
  { label: "sql-concat", re: SQL_CONCAT_PHP },
  { label: "innerHTML", re: /\binnerHTML\b/ },
];

const PY_PATTERNS: DangerousPattern[] = [
  { label: "eval", re: /\b(?:eval|exec)\s*\(/ },
  { label: "os.system", re: /\bos\.(?:system|popen)\s*\(/ },
  { label: "subprocess-shell", re: /\bsubprocess\.\w+\s*\([^)\n]{0,200}shell\s*=\s*True/ },
  { label: "pickle.loads", re: /\bpickle\.loads?\s*\(/ },
  { label: "yaml.load", re: /\byaml\.load\s*\(/ },
  { label: "sql-concat", re: SQL_CONCAT_PY },
  { label: "innerHTML", re: /\binnerHTML\b/ },
];

const GENERIC_PATTERNS: DangerousPattern[] = [
  { label: "eval", re: /\beval\s*\(/ },
  { label: "exec", re: /\b(?:exec|execSync|Runtime\.getRuntime\(\)\.exec)\s*\(/ },
  { label: "system", re: /\bsystem\s*\(/ },
  { label: "unserialize", re: /\b(?:unserialize|ObjectInputStream|Marshal\.load)\b/ },
  { label: "pickle.loads", re: /\bpickle\.loads?\s*\(/ },
  { label: "sql-concat", re: SQL_CONCAT_GENERIC },
  { label: "innerHTML", re: /\binnerHTML\b/ },
];

function patternsForExt(ext: string): DangerousPattern[] {
  switch (ext.replace(/^\./, "").toLowerCase()) {
    case "php":
    case "phtml":
      return PHP_PATTERNS;
    case "py":
      return PY_PATTERNS;
    default:
      return GENERIC_PATTERNS;
  }
}

/**
 * Skor file non-JS dari tabel pola berbahaya per ekstensi.
 *
 * Skor = jumlah pola berbeda yang cocok (positif hanya bila ada pola cocok);
 * `curses` = label pola yang cocok. Murni regex, tanpa eksekusi kode.
 */
export function scoreOther(source: string, ext: string): ScoreResult {
  const curses = patternsForExt(ext)
    .filter((p) => p.re.test(source))
    .map((p) => p.label);
  return { score: curses.length, curses };
}

const LIVE_EXTENSIONS = new Set(["js", "jsx", "ts", "tsx", "mjs", "cjs"]);

/** Deteksi penggunaan jQuery lewat teks (heuristik, tanpa eksekusi). */
export function usesJQuery(source: string): boolean {
  return /(?:\bjQuery|\$)\s*\(/.test(source);
}

/** Ekstensi huruf kecil tanpa titik, atau string kosong bila tidak ada. */
export function extensionOf(path: string): string {
  const base = path.slice(path.lastIndexOf("/") + 1);
  const dot = base.lastIndexOf(".");
  return dot <= 0 ? "" : base.slice(dot + 1).toLowerCase();
}

/**
 * 🔴 [CRITICAL - SECURITY & SANDBOX]
 * `LIVE_SANDBOX` untuk .js .jsx .ts .tsx .mjs .cjs, atau bila `source`
 * (opsional) memakai jQuery; selain itu `STATIC_RITUAL`, yang tidak pernah
 * dijalankan. Total function: berlaku untuk path apa pun.
 */
export function classifySandboxTag(path: string, source?: string): SandboxTag {
  if (LIVE_EXTENSIONS.has(extensionOf(path))) return "LIVE_SANDBOX";
  if (source !== undefined && usesJQuery(source)) return "LIVE_SANDBOX";
  return "STATIC_RITUAL";
}
