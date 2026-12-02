// 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
// Adapter Ruwatan handoff: mengubah SuspectFile LIVE_SANDBOX menjadi MissionFixture
// untuk runRuwatan(). Modul ini TIDAK mengimplementasi ulang sandbox iframe, protokol
// postMessage, timeout 1500 ms, maupun Gate 1/Gate 2; semuanya dipakai ulang dari
// src/lib/ruwatan (Requirements 4.3, 4.5).
//
// 🔴 [CRITICAL - SECURITY & SANDBOX]
// Modul ini hanya membangun data. `run` pada case diserialisasi lewat toString() dan
// dijalankan HANYA di iframe sandbox sisi klien (tanpa allow-same-origin). Tidak ada
// eval, new Function, vm, atau child_process di sini (Zero Server RCE Rule).

import type { MissionFixture } from "@/lib/ruwatan/types";
import { usesJQuery } from "./score";
import type { SuspectFile } from "./types";

type CurseKind = MissionFixture["curse"];

const CURSE_KINDS: readonly CurseKind[] = ["tuyul", "santet", "banaspati", "genderuwo"];

/** CWE per curse, sama dengan fixture Kitab Primbon agar Gate 2 memilih payload yang benar. */
const CWE_BY_CURSE: Record<CurseKind, string> = {
  tuyul: "CWE-79",
  santet: "CWE-95",
  banaspati: "CWE-89",
  genderuwo: "CWE-1321",
};

/** Guard AST yang dicari Gate 2b; Banaspati cukup lewat ketiadaan sink (query berparameter). */
const GUARD_BY_CURSE: Record<CurseKind, string | undefined> = {
  tuyul: ".text()",
  santet: "JSON.parse",
  banaspati: undefined,
  genderuwo: "blocklist",
};

/** Pola aman acuan (hanya untuk tampilan diff setelah lulus); bukan patch untuk file asli. */
const REFERENCE_PATCH_BY_CURSE: Record<CurseKind, string> = {
  tuyul: "// Pola aman: tulis data pengguna sebagai teks, bukan markup\n$(target).text(userInput);\n",
  santet: "// Pola aman: parse data, jangan eval\nconst value = JSON.parse(userInput);\n",
  banaspati: "// Pola aman: query berparameter\ndb.query('SELECT * FROM t WHERE c = ?', [userInput]);\n",
  genderuwo:
    "// Pola aman: tolak kunci berbahaya saat merge\nif (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;\n",
};

/** Slug deterministik dari path: huruf kecil, [a-z0-9-], tanpa tanda minus di ujung. */
function slugify(path: string): string {
  const slug = path
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug === "" ? "file" : slug;
}

function firstRecognizedCurse(suspect: SuspectFile): CurseKind | null {
  for (const c of suspect.curses) {
    if ((CURSE_KINDS as readonly string[]).includes(c)) return c as CurseKind;
  }
  return null;
}

/**
 * Apakah suspect punya CurseKind yang dikenali scanner.
 * UI memakai ini untuk memutuskan [ PERFORM RUWATAN ] vs panel inspect-only,
 * sehingga precondition toMissionFixture selalu terpenuhi.
 */
export function hasRecognizableCurse(suspect: SuspectFile): boolean {
  return firstRecognizedCurse(suspect) !== null;
}

/**
 * Case generik: Learner_Code harus tetap termuat tanpa error di frame dengan stub
 * `window`, `$`, `document` lokal. Mandiri (tanpa closure) karena diserialisasi.
 * Flag selesai dipasang di akhir pembungkus; SyntaxError atau throw membuatnya tidak
 * terpasang sehingga hasilnya "failed".
 */
function loadsCleanly(learnerCode: string): unknown {
  const w = window as unknown as Record<string, unknown>;
  const noop = () => undefined;
  const chain: unknown = new Proxy(noop, {
    get: (_t, p) => (p === "length" ? 0 : chain),
    apply: () => chain,
  });
  w.__rwArgs = [{ location: { hash: "" } }, chain, {}];
  w.__rwDone = false;
  const s = document.createElement("script");
  s.textContent =
    "(function (window, $, document) {" + learnerCode + "\n;window.__rwDone = true;}).apply(null, window.__rwArgs);";
  document.documentElement.appendChild(s);
  s.remove();
  return w.__rwDone === true ? "loaded" : "failed";
}

/**
 * Payload generik: memuat kode dengan stub yang sama dan TIDAK pernah memancarkan marker.
 * Penentu sebenarnya untuk file arbitrer adalah Gate 2b (AST sink + guard), karena
 * runtime tidak bisa menebak fungsi/entry point file GitHub. Mandiri untuk serialisasi.
 */
function inertPayload(learnerCode: string): unknown {
  const w = window as unknown as Record<string, unknown>;
  const noop = () => undefined;
  const chain: unknown = new Proxy(noop, {
    get: (_t, p) => (p === "length" ? 0 : chain),
    apply: () => chain,
  });
  w.__rwArgs = [{ location: { hash: "" } }, chain, {}];
  const s = document.createElement("script");
  s.textContent = "(function (window, $, document) {" + learnerCode + "\n}).apply(null, window.__rwArgs);";
  document.documentElement.appendChild(s);
  s.remove();
  return "inert";
}

/**
 * Adaptasi SuspectFile LIVE_SANDBOX menjadi MissionFixture.
 *
 * Precondition: `hasRecognizableCurse(suspect)` true; jika tidak, dilempar Error
 * (UI wajib memeriksa lebih dulu dan menampilkan panel inspect-only).
 */
export function toMissionFixture(suspect: SuspectFile): MissionFixture {
  const curse = firstRecognizedCurse(suspect);
  if (curse === null) {
    throw new Error("toMissionFixture requires a recognizable curse");
  }
  const slug = slugify(suspect.path);
  const requiredGuard = GUARD_BY_CURSE[curse];
  const cwe = CWE_BY_CURSE[curse];

  return {
    missionId: `summon-${slug}`,
    cwe,
    curse,
    language: usesJQuery(suspect.source) ? "jquery" : "javascript",
    originalSource: suspect.source,
    ...(requiredGuard !== undefined ? { requiredGuard } : {}),
    benignCases: [{ id: `summon-${slug}-loads-cleanly`, expected: "loaded", run: loadsCleanly }],
    exploitPayloads: [
      { id: `summon-${slug}-inert`, cwe, marker: `SUMMON_${curse.toUpperCase()}_PWNED_3e5a`, run: inertPayload },
    ],
    referencePatch: REFERENCE_PATCH_BY_CURSE[curse],
  };
}
