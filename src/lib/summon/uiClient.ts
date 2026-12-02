// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Adapter fetch sisi klien untuk /api/summon dan /api/mentor. Hanya memanggil route internal
// (tanpa secret). Respons dinormalisasi dan divalidasi bentuknya sebelum dipakai UI.

import type { CurseKind, HintLevel, MentorSuccessResponse } from "@/lib/mentor/types";
import type { SubmissionRequest, SummonOutcome } from "./submissionReducer";
import type { SummonErrorResponse, SummonSuccessResponse, SuspectFile } from "./types";

/** Batas kode yang dikirim ke Mentor_API (Requirement 6.4). */
export const MENTOR_MAX_CODE_CHARS = 20000;

const CURSES: readonly CurseKind[] = ["tuyul", "santet", "banaspati", "genderuwo"];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isSuspect(v: unknown): v is SuspectFile {
  return (
    isRecord(v) &&
    typeof v.path === "string" &&
    typeof v.score === "number" &&
    (v.tag === "LIVE_SANDBOX" || v.tag === "STATIC_RITUAL") &&
    Array.isArray(v.curses) &&
    v.curses.every((c) => typeof c === "string") &&
    typeof v.source === "string"
  );
}

/** Normalisasi body /api/summon menjadi SummonOutcome; bentuk tak dikenal menjadi `unreadable`. */
export function parseSummonBody(body: unknown): SummonOutcome {
  if (!isRecord(body)) return { type: "unreadable" };
  if (Array.isArray(body.suspects) && body.suspects.every(isSuspect)) {
    const response: SummonSuccessResponse = {
      suspects: body.suspects,
      truncated: body.truncated === true,
      usedDemoPreset: body.usedDemoPreset === true,
    };
    return { type: "success", response };
  }
  if (typeof body.error === "string" && typeof body.message === "string") {
    return { type: "error", error: body as unknown as SummonErrorResponse };
  }
  return { type: "unreadable" };
}

/**
 * Panggil POST /api/summon. Kegagalan jaringan (fetch melempar) dipetakan ke error `network`;
 * body non-JSON menjadi `unreadable`. Abort dilempar ulang agar pemanggil bisa mengabaikannya.
 */
export async function postSummon(
  request: SubmissionRequest,
  signal?: AbortSignal,
  fetchImpl: typeof fetch = fetch,
): Promise<SummonOutcome> {
  const payload = request.kind === "preset" ? { presetId: request.presetId } : { input: request.input };
  let res: Response;
  try {
    res = await fetchImpl("/api/summon", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    return { type: "error", error: { error: "network", message: "", demoPresetsAvailable: true } };
  }
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    return { type: "unreadable" };
  }
  return parseSummonBody(body);
}

export type MentorOutcome =
  | { ok: true; hint: MentorSuccessResponse }
  | { ok: false };

/** Panggil POST /api/mentor. Segala kegagalan menjadi `{ ok: false }` (UI menawarkan retry). */
export async function postMentor(
  body: { code: string; curse: CurseKind; hintLevel: HintLevel },
  signal?: AbortSignal,
  fetchImpl: typeof fetch = fetch,
): Promise<MentorOutcome> {
  try {
    const res = await fetchImpl("/api/mentor", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...body, code: body.code.slice(0, MENTOR_MAX_CODE_CHARS) }),
      signal,
    });
    const json: unknown = await res.json();
    if (
      res.ok &&
      isRecord(json) &&
      typeof json.hint === "string" &&
      (json.hintLevel === 1 || json.hintLevel === 2 || json.hintLevel === 3) &&
      (json.source === "llm" || json.source === "fallback")
    ) {
      return { ok: true, hint: { hint: json.hint, hintLevel: json.hintLevel, source: json.source } };
    }
    return { ok: false };
  } catch {
    if (signal?.aborted) throw new DOMException("aborted", "AbortError");
    return { ok: false };
  }
}

/** Label heuristik non-JS yang dipetakan ke CurseKind terdekat untuk Mentor_API. */
const HEURISTIC_TO_CURSE: Readonly<Record<string, CurseKind>> = {
  eval: "santet",
  exec: "santet",
  system: "santet",
  "os.system": "santet",
  "subprocess-shell": "santet",
  unserialize: "santet",
  "pickle.loads": "santet",
  "yaml.load": "santet",
  "sql-concat": "banaspati",
  innerHTML: "tuyul",
};

/** CurseKind untuk mentor dari `suspect.curses` (nilai CurseKind atau label heuristik), atau null. */
export function mentorCurseFor(suspect: SuspectFile): CurseKind | null {
  for (const c of suspect.curses) {
    if ((CURSES as readonly string[]).includes(c)) return c as CurseKind;
    if (Object.hasOwn(HEURISTIC_TO_CURSE, c)) return HEURISTIC_TO_CURSE[c];
  }
  return null;
}
