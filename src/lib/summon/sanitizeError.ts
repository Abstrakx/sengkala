// 🔴 [CRITICAL - SECURITY & SANDBOX]
// Sanitasi pesan error upstream (GitHub / LLM) sebelum dikirim ke klien.
// Risiko yang ditutup: kebocoran token (GITHUB_TOKEN, LLM_API_KEY) dan stack
// trace internal lewat body response (Requirement 10.3, 10.4).

const MAX_LENGTH = 200;
const FALLBACK_MESSAGE = 'Upstream request failed.';

/** Urutan penting: pola paling spesifik dulu, pola generik terakhir. */
const REDACTIONS: Array<[RegExp, string]> = [
  // Header/ string "Bearer <token>" atau "token <token>".
  [/\b(?:Bearer|token)\s+[A-Za-z0-9._~+/=-]{8,}/gi, '[redacted]'],
  // Token GitHub (ghp_, gho_, ghu_, ghs_, ghr_, github_pat_).
  [/\b(?:gh[pousr]_[A-Za-z0-9]{16,}|github_pat_[A-Za-z0-9_]{16,})\b/g, '[redacted]'],
  // API key berbentuk sk-... / key-... / pk-...
  [/\b(?:sk|pk|key)-[A-Za-z0-9_-]{12,}/gi, '[redacted]'],
  // Nilai key=..., apikey: ..., authorization: ... di dalam teks.
  [/\b(?:api[_-]?key|authorization|secret|password)\s*[:=]\s*\S+/gi, '[redacted]'],
  // String panjang acak (>= 32 karakter token-like), kemungkinan secret.
  [/\b[A-Za-z0-9_-]{32,}\b/g, '[redacted]'],
];

/** Baris stack trace: "at fn (file:1:2)", "at file:1:2", atau "    at ...". */
const STACK_LINE = /^\s*at\s+.+$/;

/**
 * Ubah error upstream mentah menjadi satu baris aman.
 *
 * Alur: ambil teks → buang baris stack trace → ambil baris pertama yang
 * tersisa → redaksi pola token/key → potong panjang.
 *
 * @param raw Error, string, atau nilai apa pun dari catch/upstream body.
 * @returns Satu baris tanpa token, key, atau stack trace.
 */
export function sanitizeUpstreamError(raw: unknown): string {
  let text: string;
  if (raw instanceof Error) text = raw.message;
  else if (typeof raw === 'string') text = raw;
  else text = '';

  const firstLine = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0 && !STACK_LINE.test(line));

  if (!firstLine) return FALLBACK_MESSAGE;

  let cleaned = firstLine;
  for (const [pattern, replacement] of REDACTIONS) {
    cleaned = cleaned.replace(pattern, replacement);
  }
  // Tangkap "at ..." yang menempel di tengah satu baris (trace yang di-flatten).
  cleaned = cleaned.replace(/\s+at\s+\S+\s*\(.*$/, '').trim();

  if (cleaned.length > MAX_LENGTH) cleaned = `${cleaned.slice(0, MAX_LENGTH - 3)}...`;
  return cleaned.length > 0 ? cleaned : FALLBACK_MESSAGE;
}
