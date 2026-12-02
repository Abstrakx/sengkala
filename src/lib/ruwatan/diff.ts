// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Diff Engine Ruwatan: diff baris berbasis LCS, murni dan deterministik.
// Tidak ada eksekusi kode learner; hanya manipulasi string (Zero Server RCE aman).

import type { DiffLine } from "./types";

/** Normalisasi CRLF agar perbedaan akhir baris tidak dianggap perubahan. */
function toLines(source: string): string[] {
  return source.replace(/\r\n/g, "\n").split("\n");
}

/**
 * 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
 * Membangun Diff_View baris demi baris antara sumber asli dan patch learner.
 *
 * Alur: pecah menjadi baris, hitung tabel LCS (suffix), lalu telusuri maju.
 * Baris sama -> `unchanged`; baris hanya di asli -> `removed`; hanya di patch -> `added`.
 * Jika sumber identik, semua baris `unchanged` (Req 6.8). Saat seri, `removed`
 * diutamakan sebelum `added` agar urutan hasil deterministik (Req 6.1, 6.3).
 *
 * @param original Sumber asli dari Mission_Fixture.
 * @param patched Learner_Code.
 */
export function buildDiff(original: string, patched: string): DiffLine[] {
  const a = toLines(original);
  const b = toLines(patched);
  const cols = b.length + 1;
  // Tabel datar (Uint32Array) agar hemat memori untuk file misi kecil.
  const table = new Uint32Array((a.length + 1) * cols);

  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i * cols + j] =
        a[i] === b[j]
          ? table[(i + 1) * cols + j + 1] + 1
          : Math.max(table[(i + 1) * cols + j], table[i * cols + j + 1]);
    }
  }

  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      out.push({ line: a[i], marker: "unchanged" });
      i++;
      j++;
    } else if (table[(i + 1) * cols + j] >= table[i * cols + j + 1]) {
      out.push({ line: a[i], marker: "removed" });
      i++;
    } else {
      out.push({ line: b[j], marker: "added" });
      j++;
    }
  }
  while (i < a.length) out.push({ line: a[i++], marker: "removed" });
  while (j < b.length) out.push({ line: b[j++], marker: "added" });
  return out;
}

/**
 * Kebalikan `buildDiff`: menerapkan baris `removed`/`added` ke sumber asli
 * sehingga menghasilkan sumber patch (Req 6.7). Hanya untuk tes; bukan kode produksi.
 * Melempar Error jika diff tidak cocok dengan `original`.
 */
export function applyDiff(original: string, diff: DiffLine[]): string {
  const a = toLines(original);
  let cursor = 0;
  const result: string[] = [];
  for (const entry of diff) {
    if (entry.marker === "added") {
      result.push(entry.line);
      continue;
    }
    if (a[cursor] !== entry.line) {
      throw new Error(`Diff does not match original at line ${cursor + 1}`);
    }
    cursor++;
    if (entry.marker === "unchanged") result.push(entry.line);
  }
  if (cursor !== a.length) throw new Error("Diff does not consume the whole original");
  return result.join("\n");
}
