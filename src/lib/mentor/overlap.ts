// 🔴 [CRITICAL - SECURITY & SANDBOX]
// Anti-cheat Mentor_API: membuang hint LLM yang hampir menyalin seluruh kode
// perbaikan (Requirement 7.4, 7.5). Murni: hanya manipulasi string, tanpa eksekusi kode.

/** Ambang overlap: lebih dari 80 persen baris kode yang dikirim. */
const OVERLAP_THRESHOLD = 0.8;

const FENCE_RE = /```[^\n]*\n([\s\S]*?)```/g;

/** Normalisasi baris: trim dan buang baris kosong agar spasi tidak mengelabui guard. */
function toLineSet(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

/**
 * 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
 * Mengembalikan true bila sebuah blok kode di `candidateHintText` mereproduksi
 * lebih dari 80% baris `submittedCode` (patch hampir lengkap, mis. tanpa baris
 * rentan). Blok = isi code fence; teks penuh juga diperiksa sebagai satu blok agar
 * balasan tanpa fence (kode mentah) tidak lolos. Prosa tidak akan cocok dengan
 * baris kode, jadi hint Socratic biasa tidak memicu guard ini.
 */
export function exceedsOverlapThreshold(submittedCode: string, candidateHintText: string): boolean {
  const submitted = toLineSet(submittedCode);
  if (submitted.length === 0) return false;

  const blocks: string[] = [candidateHintText];
  for (const m of candidateHintText.matchAll(FENCE_RE)) blocks.push(m[1]);

  const uniqueSubmitted = Array.from(new Set(submitted));
  for (const block of blocks) {
    const blockLines = new Set(toLineSet(block));
    let hit = 0;
    for (const line of uniqueSubmitted) if (blockLines.has(line)) hit++;
    if (hit / uniqueSubmitted.length > OVERLAP_THRESHOLD) return true;
  }
  return false;
}
