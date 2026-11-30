// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Batas antara UI Summon dan pipeline sungguhan (GitHub REST API + scanner Babel).
// Pipeline dibangun di fase summon-mode. Sampai saat itu, fungsi ini jujur melapor "belum terhubung".

export interface SuspectFile {
  path: string;
  curses: string[];
  detail: string;
  mode: "live" | "static";
  source: string;
}

export class SummonUnavailableError extends Error {
  constructor() {
    super("The Summon pipeline is not connected yet. Curated missions in Kitab Primbon work now.");
    this.name = "SummonUnavailableError";
  }
}

/** Fetch a public GitHub repo or file and rank suspect files. */
export async function summonRepo(url: string): Promise<SuspectFile[]> {
  void url;
  throw new SummonUnavailableError();
}

/** Scan a pasted snippet into a custom Rajah graph. */
export async function summonSnippet(code: string): Promise<SuspectFile[]> {
  void code;
  throw new SummonUnavailableError();
}
