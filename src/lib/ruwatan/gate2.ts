/**
 * Gate 2 (Exploit Check): memastikan kerentanan benar-benar tertutup.
 *
 * Alur: pilih Exploit_Payload dengan cwe == fixture.cwe -> jalankan SEMUA via runInSandbox
 * (kind 'exploit' + marker) -> baru setelah semuanya selesai tentukan hasil runtime ->
 * jalankan checkAstSink (selalu dievaluasi) -> passed = runtime AND ast.
 */

import { checkAstSink } from './astSinkCheck';
import { buildCaseInstruction, type RunInSandbox } from './gate1';
import type { CaseOutcome, GateResult, MissionFixture, ScanResult } from './types';

interface RuntimeSweep {
  passed: boolean;
  reason: string;
  cases: CaseOutcome[];
}

/**
 * 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
 * Sapuan payload runtime. Aturan hasil per payload:
 * - marker teramati -> exploit berhasil (gagal, meski ada error);
 * - error tanpa marker -> exploit dinetralkan (lulus);
 * - timeout / sandbox-terminated -> gagal (frame sudah dibuang, sisa payload tidak bisa jalan).
 * Hasil direkam hanya setelah seluruh payload selesai (Requirement 4.4, 4.5).
 */
async function runPayloadSweep(
  fixture: MissionFixture,
  learnerCode: string,
  runInSandbox: RunInSandbox,
): Promise<RuntimeSweep> {
  const payloads = fixture.exploitPayloads.filter((p) => p.cwe === fixture.cwe);
  const cases: CaseOutcome[] = [];
  let firstMarkerId: string | null = null;
  let abortReason: string | null = null;

  for (const payload of payloads) {
    const outcome = await runInSandbox({
      caseId: payload.id,
      kind: 'exploit',
      instruction: buildCaseInstruction(payload.run, learnerCode),
      marker: payload.marker,
    });

    const markerObserved = outcome.markerObserved === true;
    if (markerObserved) {
      cases.push({ caseId: payload.id, passed: false, actual: outcome.result, markerObserved: true });
      firstMarkerId ??= payload.id;
      continue;
    }

    if (outcome.timedOut) {
      cases.push({ caseId: payload.id, passed: false, errorMessage: 'timeout', markerObserved: false });
      abortReason ??= 'timeout';
      break;
    }

    if (outcome.errorMessage === 'sandbox-terminated') {
      cases.push({ caseId: payload.id, passed: false, errorMessage: 'sandbox-terminated', markerObserved: false });
      abortReason ??= 'sandbox-terminated';
      break;
    }

    // Error lain tanpa marker = payload gagal mengeksploitasi (dinetralkan).
    cases.push({
      caseId: payload.id,
      passed: true,
      actual: outcome.result,
      markerObserved: false,
      ...(outcome.errorMessage !== undefined ? { errorMessage: outcome.errorMessage } : {}),
    });
  }

  if (firstMarkerId !== null) return { passed: false, reason: 'exploit-payload-succeeded', cases };
  if (abortReason !== null) return { passed: false, reason: abortReason, cases };
  return { passed: true, reason: 'ok', cases };
}

/**
 * Mengevaluasi Gate 2. Sub-check runtime dan AST selalu dievaluasi keduanya;
 * reason kegagalan memprioritaskan runtime, lalu AST (Requirement 5.6, 5.7).
 */
export async function evaluateGate2(
  fixture: MissionFixture,
  learnerCode: string,
  runInSandbox: RunInSandbox,
  scan: (sourceCode: string) => ScanResult,
): Promise<GateResult> {
  const runtime = await runPayloadSweep(fixture, learnerCode, runInSandbox);
  const ast = checkAstSink(fixture, learnerCode, scan);

  const passed = runtime.passed && ast.passed;
  const reason = !runtime.passed ? runtime.reason : ast.reason;

  return {
    gate: 2,
    passed,
    reason,
    cases: runtime.cases,
    evaluated: true,
    mode: 'dynamic',
    astWarning: ast.astWarning,
  };
}
