// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Semua teks UI Summon Mode dalam satu modul agar mudah diaudit: tidak boleh ada em dash
// (Requirement 9.5) dan setiap jenis error punya pesan yang berbeda (Requirement 9.3).
// Hanya string polos (tanpa JSX) sehingga test statis bisa memindai semuanya.

import type { SummonErrorKind } from "./types";

/** Error tampilan: semua SummonErrorKind plus kegagalan baca respons di sisi klien. */
export type ViewErrorKind = Exclude<SummonErrorKind, "no-candidates" | "no-curses-found"> | "parse-failure";

/** Alasan Empty state (bukan kegagalan). */
export type EmptyReason = "empty-input" | "no-candidates" | "no-curses-found";

export interface CopyMessage {
  title: string;
  body: string;
}

export const ERROR_COPY: Readonly<Record<ViewErrorKind, CopyMessage>> = {
  "invalid-url": {
    title: "INVALID URL",
    body: "Expected a public repository URL (https://github.com/owner/repo), a file URL (https://github.com/owner/repo/blob/main/path), or a pasted code snippet. Only github.com is accepted.",
  },
  "not-found": {
    title: "REPOSITORY NOT FOUND OR PRIVATE",
    body: "GitHub could not find this repository, or it is private. Check the spelling, or try a public repository.",
  },
  "rate-limited": {
    title: "GITHUB RATE LIMIT REACHED",
    body: "GitHub is limiting requests right now. Wait for the limit to reset, or summon one of the offline Demo Presets below.",
  },
  network: {
    title: "NETWORK FAILURE",
    body: "The altar could not reach GitHub in time. Check your connection and retry, or summon an offline Demo Preset.",
  },
  "oversized-input": {
    title: "INPUT TOO LARGE",
    body: "Input is limited to 200000 characters. Paste a smaller snippet or link to a single file.",
  },
  "parse-failure": {
    title: "RESPONSE COULD NOT BE READ",
    body: "The summon response was not in the expected format. Retry, or summon an offline Demo Preset.",
  },
};

export const EMPTY_COPY: Readonly<Record<EmptyReason, CopyMessage>> = {
  "empty-input": {
    title: "NOTHING TO SUMMON",
    body: "A GitHub URL or a code snippet is required. Paste one above, or pick a Demo Preset.",
  },
  "no-candidates": {
    title: "NO SCANNABLE SOURCE",
    body: "This repository has no scannable source after filtering out dependencies, lockfiles, binaries, and minified files.",
  },
  "no-curses-found": {
    title: "NO CURSES FOUND",
    body: "The files that were scanned look clean to the Rajah. Try another repository or a Demo Preset.",
  },
};

export const LOADING_STEP_COPY = {
  "fetching-tree": "Step 1 of 3: fetching the repository tree...",
  filtering: "Step 2 of 3: filtering dependencies, lockfiles, and binaries...",
  scoring: "Step 3 of 3: scoring files and ranking the Top 3 suspects...",
} as const;

export const SUMMON_COPY = {
  kicker: "ALTAR SUMMON | PUBLIC GITHUB REPO, FILE URL, OR RAW SNIPPET",
  heading: "SUMMON REAL CODE FOR A CURSE AUDIT",
  inputLabel: "GitHub URL or code snippet",
  inputPlaceholder: "https://github.com/owner/repo  (or paste code here)",
  submit: "[ SUMMON ]",
  submitBusy: "[ SUMMONING... ]",
  retry: "[ RETRY ]",
  presetsHeading: "OFFLINE DEMO PRESETS (NO NETWORK NEEDED)",
  presetsHint: "Always available, even when GitHub is unreachable.",
  idle: "No code summoned yet. Submit a URL or snippet, or pick a Demo Preset.",
  truncatedNotice: "GitHub returned a partial tree. Results come from the files that were returned.",
  resetAtPrefix: "Limit resets at: ",
  demoNotice: "Showing an offline Demo Preset. No network request was made.",
  suspectsHeading: "TOP 3 SUSPECT FILES",
  scoreLabel: "SCORE",
  liveTag: "LIVE SANDBOX",
  staticTag: "STATIC RITUAL",
  selectSuspect: "[ OPEN ]",
  selectedSuspect: "[ OPENED ]",
  inspectOnlyHeading: "INSPECT ONLY",
  inspectOnlyBody:
    "No known curse pattern was recognized in this file, so there is no Ruwatan to perform. Read the source below as text.",
  liveHeading: "LIVE SANDBOX | RUWATAN",
  liveBody:
    "Edit the code to cleanse it, then perform Ruwatan. It runs only inside an isolated browser iframe with a 1500ms guard. Nothing runs on the server.",
  learnerCodeLabel: "Code to cleanse (editable text)",
  resetCode: "[ RESET CODE ]",
  staticHeading: "STATIC RITUAL | ANALYSIS ONLY",
  staticBody:
    "This file is not JavaScript, so it is never executed, anywhere. The Rajah below shows pattern analysis only.",
  staticPatterns: "DETECTED PATTERNS",
  sourceHeading: "SOURCE (TEXT ONLY)",
  mentorHeading: "AI MENTOR (SOCRATIC)",
  mentorIdle: "Ask for hint 1 to begin. Each hint unlocks after the previous one is shown.",
  mentorLoading: "The mentor is reading the smoke...",
  mentorFirst: "[ ASK HINT 1 ]",
  mentorNext: "[ UNLOCK NEXT HINT ]",
  mentorRetry: "[ RETRY HINT ]",
  mentorDone: "All hints unlocked. The fix is yours to write.",
  mentorError: "The mentor could not answer. Retry the same hint.",
  mentorNoCurse: "The mentor needs a recognized curse pattern, and none was found in this file.",
  mentorTruncated: "Only the first 20000 characters of this file are sent to the mentor.",
  offlineHintLabel: "OFFLINE RITUAL HINT",
  llmHintLabel: "AI MENTOR HINT",
} as const;

/** Label langkah hint untuk header daftar hint. */
export const HINT_STEP_LABEL = ["HOW IT FLOWS", "GUIDING QUESTION", "SAFE PATTERN"] as const;

/** Semua string copy (rata) untuk audit statis, misalnya pemindaian em dash. */
export function allCopyStrings(): string[] {
  const out: string[] = [];
  const pushMessages = (rec: Readonly<Record<string, CopyMessage>>) => {
    for (const m of Object.values(rec)) out.push(m.title, m.body);
  };
  pushMessages(ERROR_COPY);
  pushMessages(EMPTY_COPY);
  out.push(...Object.values(LOADING_STEP_COPY), ...Object.values(SUMMON_COPY), ...HINT_STEP_LABEL);
  return out;
}
