// 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
// Input_Parser Summon Mode. Fungsi murni (tanpa I/O, tanpa env) agar dipakai
// bersama oleh form klien (feedback instan) dan handler server (klasifikasi
// otoritatif sebelum request jaringan apa pun).

import type { ParsedInput } from './types';

/** Batas panjang input (karakter) sebelum ditolak sebagai `oversized`. */
export const MAX_INPUT_CHARS = 200_000;

/**
 * 🔴 [CRITICAL - SECURITY & SANDBOX]
 * Allowlist owner/repo. Mencegah path traversal dan injeksi segmen saat nilai
 * ini kelak disusun menjadi URL api.github.com (Requirement 10.1).
 */
export const OWNER_REPO_PATTERN = /^[A-Za-z0-9_.-]+$/;

const ALLOWED_HOSTS = new Set(['github.com', 'www.github.com']);

/** Aman terhadap `%` rusak: kembalikan teks asli bila decode gagal. */
function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/** "." dan ".." lolos regex tetapi berbahaya sebagai segmen path. */
function isValidName(name: string): boolean {
  return OWNER_REPO_PATTERN.test(name) && name !== '.' && name !== '..';
}

/**
 * Teks dianggap URL bila satu token tanpa spasi yang diawali `http(s)://`
 * atau `github.com/` / `www.github.com/`. Kode biasa tidak pernah cocok.
 */
function looksLikeUrl(text: string): boolean {
  if (/\s/.test(text)) return false;
  return /^https?:\/\//i.test(text) || /^(www\.)?github\.com(\/|$)/i.test(text);
}

/**
 * Klasifikasikan input mentah pelajar.
 *
 * Alur: kosong -> oversized -> bukan URL (Raw_Snippet) -> validasi host ->
 * ekstrak owner/repo -> Repo_URL atau File_URL (`/blob/{ref}/{path}`).
 * Parsing dilakukan manual (bukan `new URL`) supaya segmen `.`/`..` tidak
 * dinormalisasi diam-diam. `ref` hanya satu segmen; sisanya menjadi `path`.
 *
 * @param raw teks yang dikirim pelajar
 */
export function parseInput(raw: string): ParsedInput {
  if (raw.trim().length === 0) return { kind: 'invalid', reason: 'empty' };
  if (raw.length > MAX_INPUT_CHARS) return { kind: 'invalid', reason: 'oversized' };

  const text = raw.trim();
  if (!looksLikeUrl(text)) return { kind: 'raw-snippet', code: raw };

  const withoutScheme = text.replace(/^https?:\/\//i, '');
  const slashAt = withoutScheme.indexOf('/');
  const host = (slashAt === -1 ? withoutScheme : withoutScheme.slice(0, slashAt)).toLowerCase();
  const rest = slashAt === -1 ? '' : withoutScheme.slice(slashAt);

  // Host harus persis github.com (tanpa userinfo/port) agar tidak ada host menyamar.
  if (!ALLOWED_HOSTS.has(host)) return { kind: 'invalid', reason: 'bad-host' };

  const pathname = rest.split(/[?#]/, 1)[0];
  const segments = pathname.split('/').filter((s) => s.length > 0).map(safeDecode);

  if (segments.length < 2) return { kind: 'invalid', reason: 'missing-owner-or-repo' };

  const owner = segments[0];
  const repo = segments[1].replace(/\.git$/, '');
  if (!isValidName(owner) || !isValidName(repo)) {
    return { kind: 'invalid', reason: 'missing-owner-or-repo' };
  }

  if (segments[2] === 'blob' && segments.length >= 5) {
    return {
      kind: 'file-url',
      owner,
      repo,
      ref: segments[3],
      path: segments.slice(4).join('/'),
    };
  }

  return { kind: 'repo-url', owner, repo };
}

/**
 * Susun Repo_URL kanonik. Dipakai property test round-trip (Property 2).
 * Catatan: repo berakhiran `.git` dan nama `.`/`..` tidak round-trip
 * (suffix `.git` dibuang, segmen titik ditolak), jadi generator harus menghindarinya.
 */
export function formatRepoUrl(owner: string, repo: string): string {
  return `https://github.com/${owner}/${repo}`;
}
