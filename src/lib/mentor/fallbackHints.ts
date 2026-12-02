// 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
// Tabel Fallback_Hint deterministik: 4 kutukan x 3 level = 12 hint tertulis.
// Dipakai saat LLM_Endpoint tidak tersedia, atau saat jawaban LLM ditolak guard overlap.

import type { CurseKind, HintLevel } from './types';

/** Urutan kutukan dan level yang didukung (sumber tunggal untuk iterasi di test). */
export const CURSE_KINDS: readonly CurseKind[] = ['tuyul', 'santet', 'banaspati', 'genderuwo'];
export const HINT_LEVELS: readonly HintLevel[] = [1, 2, 3];

/**
 * Ladder pedagogi (no-spoiler):
 * - Level 1: jalur source -> sink dan dampak exploit.
 * - Level 2: nama API/pola rentan, diakhiri pertanyaan pemandu.
 * - Level 3: nama pola aman saja, tanpa menulis file hasil perbaikan lengkap.
 * Semua teks prosa murni: tanpa blok kode, tanpa em dash.
 */
const FALLBACK_HINTS: Readonly<Record<CurseKind, Readonly<Record<HintLevel, string>>>> = {
  tuyul: {
    1: 'Tuyul steals through the page itself. Text typed by a visitor (a comment, a name, a URL parameter) travels into a call that parses it as HTML. The browser then treats the visitor\'s words as markup, so an attacker can slip in an element with an event handler that runs their script inside your page, reading cookies or acting as the user.',
    2: 'Look for the place where untrusted text is handed to an HTML-parsing API such as .html(), innerHTML, or insertAdjacentHTML. That call turns data into live markup. Which jQuery or DOM method would insert the same value while treating it purely as text, never as tags?',
    3: 'The safe pattern is to insert untrusted values as plain text. In jQuery, use .text() instead of .html(); in the DOM, use textContent instead of innerHTML. Apply it only where the value is data, and rewrite that one line yourself.',
  },
  santet: {
    1: 'Santet is a curse cast through a string. Input from a request or a form flows into a function that evaluates it as code, so whatever the sender writes is run with your page\'s authority. An attacker can send an expression that reads secrets, calls internal functions, or changes state, and your program obeys.',
    2: 'Find the call that turns a string into running code, such as eval(), new Function(), or a string passed to setTimeout. The input is supposed to be data, not instructions. What built-in could read this string as pure data and fail loudly if it holds anything else?',
    3: 'The safe pattern is to parse data as data. Use JSON.parse() inside a try/catch for structured input, and never evaluate the string. If you need to choose behavior, map known keys to fixed functions instead of executing text.',
  },
  banaspati: {
    1: 'Banaspati burns through the database. A value from the user is glued directly into the text of an SQL statement, so the database cannot tell the query\'s structure from the visitor\'s data. An attacker can close the quote and add their own clauses, such as always-true conditions to bypass a login or commands that dump other tables.',
    2: 'Find where the query string is built with concatenation or a template literal that includes user input. That is the vulnerable pattern. How could the database receive the statement and the values in separate channels, so the values can never change the statement\'s shape?',
    3: 'The safe pattern is a parameterized query (a prepared statement). Write the SQL with placeholders such as ? or $1, and pass the user values as a separate argument list to the driver. Do not splice values into the SQL text yourself.',
  },
  genderuwo: {
    1: 'Genderuwo hides inside the object. A key that comes from outside (a query field, a JSON property, a form name) is used to read or write on an object. If the key is __proto__ or constructor, the write lands on the shared prototype, and every object in the program inherits the attacker\'s values, which can flip flags like isAdmin.',
    2: 'Find the loop or assignment that uses an externally supplied key without checking it, such as a recursive merge or obj[key] = value. Inherited properties count as present too. Which check can prove a key belongs to the object itself, and how would you refuse the dangerous names?',
    3: 'The safe pattern is to check own properties with Object.hasOwn(obj, key) before trusting a key, and to reject __proto__, constructor, and prototype or use an allowlist of expected keys. Creating the target with Object.create(null) also removes the prototype from play.',
  },
};

/**
 * Mengembalikan hint offline untuk kombinasi (curse, level).
 * Deterministik: string yang sama untuk input yang sama pada setiap panggilan (Req 8.4).
 */
export function getFallbackHint(curse: CurseKind, level: HintLevel): string {
  return FALLBACK_HINTS[curse][level];
}
