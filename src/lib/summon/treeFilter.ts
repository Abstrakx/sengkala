// 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
// Tree_Filter: menyaring git tree GitHub sebelum fetch isi file. Fungsi murni,
// tanpa I/O, supaya hasilnya deterministik dan idempoten.

import type { GitTreeEntry } from './types';

/** Batas ukuran blob yang dipertahankan (byte, inklusif). */
const MIN_SIZE = 1;
const MAX_SIZE = 200000;

/** Lockfile yang dibuang berdasarkan nama file (basename). */
const LOCKFILES: ReadonlySet<string> = new Set([
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'composer.lock',
  'pipfile.lock',
  'poetry.lock',
]);

/** Ekstensi biner: gambar, font, arsip, executable, media. */
const BINARY_EXTENSIONS: ReadonlySet<string> = new Set([
  // image
  'png', 'jpg', 'jpeg', 'gif', 'bmp', 'ico', 'webp', 'svgz', 'tif', 'tiff', 'avif', 'psd',
  // font
  'woff', 'woff2', 'ttf', 'otf', 'eot',
  // archive
  'zip', 'tar', 'gz', 'tgz', 'bz2', 'xz', '7z', 'rar', 'jar', 'war',
  // executable / compiled
  'exe', 'dll', 'so', 'dylib', 'bin', 'class', 'o', 'a', 'pyc', 'wasm', 'msi', 'apk',
  // media
  'mp3', 'mp4', 'wav', 'ogg', 'flac', 'avi', 'mov', 'mkv', 'webm', 'm4a', 'wmv',
  // dokumen biner
  'pdf',
]);

/** True bila path termasuk Excluded_Path (node_modules, lockfile, biner, .min.js). */
function isExcludedPath(path: string): boolean {
  const segments = path.split('/');
  // Segmen direktori node_modules di kedalaman mana pun.
  if (segments.some((s) => s.toLowerCase() === 'node_modules')) return true;

  const base = (segments[segments.length - 1] ?? '').toLowerCase();
  if (LOCKFILES.has(base)) return true;
  if (base.endsWith('.min.js')) return true;

  const dot = base.lastIndexOf('.');
  if (dot > 0 || (dot === 0 && base.length > 1)) {
    if (BINARY_EXTENSIONS.has(base.slice(dot + 1))) return true;
  }
  return false;
}

/**
 * Menyaring entri git tree: hanya `blob` berukuran 1..200000 byte, tanpa
 * node_modules, lockfile, ekstensi biner, atau `.min.js`. Urutan input
 * dipertahankan dan input tidak dimutasi.
 */
export function filterTree(entries: GitTreeEntry[]): GitTreeEntry[] {
  return entries.filter((e) => {
    if (e.type !== 'blob') return false;
    if (typeof e.size !== 'number' || !Number.isFinite(e.size)) return false;
    if (e.size < MIN_SIZE || e.size > MAX_SIZE) return false;
    return !isExcludedPath(e.path);
  });
}
