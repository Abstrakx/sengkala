// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Tipe bersama untuk Mentor_API (/api/mentor), Socratic hint ladder, dan fallback hint.
// Hanya tipe: tidak ada logika runtime di modul ini.

/** Jenis kutukan yang dikenali Mentor_API (selaras dengan kunci Fallback_Hint). */
export type CurseKind = 'tuyul' | 'santet' | 'banaspati' | 'genderuwo';

/** Level hint Socratic: 1 = penjelasan, 2 = petunjuk API, 3 = nama pola aman. */
export type HintLevel = 1 | 2 | 3;

/** Asal hint: `llm` dari LLM_Endpoint, `fallback` dari tabel deterministik. */
export type HintSource = 'llm' | 'fallback';

/**
 * 🔴 [CRITICAL - SECURITY & SANDBOX]
 * Body request /api/mentor. `code` adalah data tidak tepercaya: hanya boleh
 * dikirim ke prompt sebagai teks terpagari, tidak pernah dieksekusi.
 */
export interface MentorRequestBody {
  code: string;
  curse: CurseKind;
  hintLevel: HintLevel;
}

/** Respons sukses /api/mentor. */
export interface MentorSuccessResponse {
  hint: string;
  hintLevel: HintLevel;
  source: HintSource;
}

/** Respons error /api/mentor. `error` sudah disanitasi (tanpa API key / stack trace). */
export interface MentorErrorResponse {
  error: string;
}
