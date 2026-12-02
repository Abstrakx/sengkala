/**
 * Gate 1 (Functional Check): memastikan fitur normal tetap bekerja setelah patch.
 *
 * Alur: deteksi kode kosong/komentar saja -> gagal 'no-functional-code' TANPA menyentuh
 * sandbox -> jalankan setiap BenignCase tepat sekali via runInSandbox -> bandingkan
 * actual vs expected (structural equality). Timeout / sandbox-terminated menghentikan
 * sisa case karena frame sudah dibuang.
 */

import type { SandboxInstruction, SandboxOutcome } from './sandbox';
import type { CaseOutcome, GateResult, MissionFixture } from './types';

export type RunInSandbox = (instruction: SandboxInstruction) => Promise<SandboxOutcome>;

/**
 * 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
 * Kode tanpa pernyataan fungsional (kosong, spasi, atau komentar saja) wajib gagal agar
 * learner tidak lolos dengan menghapus kode (anti-cheat Gate 1, Requirement 3.5).
 * Komentar dibuang dengan regex; jika masih ada karakter non-spasi, kode dianggap
 * fungsional (string yang berisi "//" tetap meninggalkan sisa token sehingga aman).
 */
export function isFunctionallyEmpty(code: string): boolean {
  const stripped = code
    .replace(/\/\*[\s\S]*?(?:\*\/|$)/g, '')
    .replace(/\/\/[^\n\r]*/g, '');
  return stripped.trim().length === 0;
}

/** 🟢 [PLUMBING / TS HELPERS / TESTS] Structural equality untuk hasil yang lolos structured clone. */
export function structuralEquals(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a === 'number' && typeof b === 'number') return Number.isNaN(a) && Number.isNaN(b);
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (a instanceof Date || b instanceof Date) {
    return a instanceof Date && b instanceof Date && a.getTime() === b.getTime();
  }
  const aIsArray = Array.isArray(a);
  if (aIsArray !== Array.isArray(b)) return false;
  if (aIsArray) {
    const arrA = a as unknown[];
    const arrB = b as unknown[];
    return arrA.length === arrB.length && arrA.every((item, i) => structuralEquals(item, arrB[i]));
  }
  const objA = a as Record<string, unknown>;
  const objB = b as Record<string, unknown>;
  const keysA = Object.keys(objA);
  const keysB = Object.keys(objB);
  if (keysA.length !== keysB.length) return false;
  return keysA.every(
    (key) => Object.prototype.hasOwnProperty.call(objB, key) && structuralEquals(objA[key], objB[key]),
  );
}

/**
 * 🔴 [CRITICAL - SECURITY & SANDBOX]
 * Merangkai badan fungsi yang dijalankan HANYA di dalam iframe sandbox. learnerCode
 * disisipkan sebagai literal JSON (bukan konkatenasi mentah) sehingga tidak bisa keluar
 * dari argumen string. Tidak ada eval/new Function di modul ini; eksekusi dilakukan runner.
 */
export function buildCaseInstruction(run: (learnerCode: string) => unknown, learnerCode: string): string {
  const literal = JSON.stringify(learnerCode).replace(/</g, '\\u003c');
  return `return (${run.toString()})(${literal});`;
}

function gate1Result(passed: boolean, reason: string, cases: CaseOutcome[]): GateResult {
  return { gate: 1, passed, reason, cases, evaluated: true, mode: 'dynamic' };
}

/**
 * Mengevaluasi Gate 1. Tidak pernah melempar untuk kegagalan kasus; semuanya dilaporkan
 * sebagai GateResult gagal dengan reason yang sesuai.
 */
export async function evaluateGate1(
  fixture: MissionFixture,
  learnerCode: string,
  runInSandbox: RunInSandbox,
): Promise<GateResult> {
  if (isFunctionallyEmpty(learnerCode)) {
    return gate1Result(false, 'no-functional-code', []);
  }

  const cases: CaseOutcome[] = [];
  let failureReason: string | null = null;

  for (const benign of fixture.benignCases) {
    const outcome = await runInSandbox({
      caseId: benign.id,
      kind: 'benign',
      instruction: buildCaseInstruction(benign.run, learnerCode),
    });

    if (outcome.timedOut) {
      cases.push({ caseId: benign.id, passed: false, expected: benign.expected, errorMessage: 'timeout' });
      failureReason ??= 'timeout';
      break; // frame sudah dibuang runner; case sisanya tidak bisa dijalankan
    }

    if (outcome.errorMessage !== undefined) {
      cases.push({ caseId: benign.id, passed: false, expected: benign.expected, errorMessage: outcome.errorMessage });
      failureReason ??= outcome.errorMessage;
      if (outcome.errorMessage === 'sandbox-terminated') break;
      continue;
    }

    const passed = structuralEquals(outcome.result, benign.expected);
    cases.push({ caseId: benign.id, passed, actual: outcome.result, expected: benign.expected });
    if (!passed) failureReason ??= 'case-mismatch';
  }

  return failureReason === null ? gate1Result(true, 'ok', cases) : gate1Result(false, failureReason, cases);
}
