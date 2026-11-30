// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Diff baris sederhana berbasis LCS. Cukup untuk file misi kecil (di bawah 200 baris).

export type DiffKind = "same" | "removed" | "added";

export interface DiffLine {
  kind: DiffKind;
  /** 1-based line number in the "before" text, when the line exists there. */
  oldLine?: number;
  /** 1-based line number in the "after" text, when the line exists there. */
  newLine?: number;
  text: string;
}

/** Line diff between two texts (longest common subsequence). */
export function diffLines(before: string, after: string): DiffLine[] {
  const a = before.split("\n");
  const b = after.split("\n");
  const rows = a.length + 1;
  const cols = b.length + 1;
  const table: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));

  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }

  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      out.push({ kind: "same", oldLine: i + 1, newLine: j + 1, text: a[i] });
      i++;
      j++;
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      out.push({ kind: "removed", oldLine: i + 1, text: a[i] });
      i++;
    } else {
      out.push({ kind: "added", newLine: j + 1, text: b[j] });
      j++;
    }
  }
  while (i < a.length) out.push({ kind: "removed", oldLine: i + 1, text: a[i++] });
  while (j < b.length) out.push({ kind: "added", newLine: j + 1, text: b[j++] });
  return out;
}

/** Keep changed lines plus `context` lines around them. */
export function trimContext(lines: DiffLine[], context = 1): DiffLine[] {
  const keep = new Set<number>();
  lines.forEach((line, index) => {
    if (line.kind === "same") return;
    for (let k = Math.max(0, index - context); k <= Math.min(lines.length - 1, index + context); k++) {
      keep.add(k);
    }
  });
  return lines.filter((_, index) => keep.has(index));
}
