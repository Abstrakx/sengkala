/**
 * Entry point tunggal Dual-Gate Ruwatan Harness.
 *
 * Alur: pilih mode (JS/jQuery = dynamic, selain itu = Static Ritual) -> dynamic: sesi sandbox
 * baru -> Gate 1 -> Gate 2 hanya jika Gate 1 lulus -> teardown (finally) -> diff + receipt
 * hanya jika kedua gate lulus. Static Ritual hanya memanggil scan(), tanpa frame.
 */

import { scan as defaultScan } from '@/lib/scanner';
import { buildDiff } from './diff';
import { evaluateGate1, isFunctionallyEmpty } from './gate1';
import { evaluateGate2 } from './gate2';
import { buildReceipt } from './receipt';
import { createSandboxSession, type SandboxSession } from './sandbox';
import type { GateResult, MissionFixture, RunRuwatanResult, ScanResult } from './types';

export { SandboxCreationError } from './sandbox';
export type * from './types';

/** 🟢 [PLUMBING / TS HELPERS / TESTS] Dependensi yang dapat disuntik agar orkestrasi bisa diuji. */
export interface RuwatanDeps {
  createSession: () => Promise<SandboxSession>;
  scan: (sourceCode: string) => ScanResult;
  now: () => Date;
}

const defaultDeps: RuwatanDeps = {
  createSession: createSandboxSession,
  scan: defaultScan,
  now: () => new Date(),
};

function isDynamicLanguage(language: string): boolean {
  return language === 'javascript' || language === 'jquery';
}

/**
 * 🔴 [CRITICAL - SECURITY & SANDBOX]
 * Static Ritual: kode non-JS TIDAK PERNAH dieksekusi dan tidak ada frame dibuat
 * (Zero Server RCE, Requirement 10.1). Hanya scan() yang dipanggil (tanpa duplikasi
 * logika scanner). Kedua GateResult diberi mode 'static' (Requirement 10.2).
 */
function runStaticRitual(
  fixture: MissionFixture,
  learnerCode: string,
  scan: RuwatanDeps['scan'],
): { gate1: GateResult; gate2: GateResult } {
  const result = scan(learnerCode);
  const warning = result.warning ?? null;
  const matching = result.findings.filter((f) => f.curse === fixture.curse);
  const empty = isFunctionallyEmpty(learnerCode);

  const gate1: GateResult = {
    gate: 1,
    passed: !empty,
    reason: empty ? 'no-functional-code' : 'ok',
    cases: [],
    evaluated: true,
    mode: 'static',
  };

  let reason = 'ok';
  if (warning) reason = 'ast-parse-warning';
  else if (matching.length > 0) reason = 'ast-sink-finding';

  const gate2: GateResult = {
    gate: 2,
    passed: reason === 'ok',
    reason,
    cases: [],
    evaluated: true,
    mode: 'static',
    astWarning: warning
      ? { message: warning.message, line: warning.line, column: warning.column }
      : null,
  };
  return { gate1, gate2 };
}

/**
 * Varian internal dengan dependensi yang dapat disuntik (untuk tes).
 * SandboxCreationError dari createSession dipropagasi ke pemanggil (UI retry, Requirement 9.5).
 */
export async function runRuwatanWithDeps(
  fixture: MissionFixture,
  learnerCode: string,
  deps: RuwatanDeps,
): Promise<RunRuwatanResult> {
  let gate1: GateResult;
  let gate2: GateResult;

  if (!isDynamicLanguage(fixture.language)) {
    ({ gate1, gate2 } = runStaticRitual(fixture, learnerCode, deps.scan));
  } else {
    // Sesi baru per run (Requirement 1.7); dibuang di finally apa pun hasilnya (1.5).
    const session = await deps.createSession();
    try {
      gate1 = await evaluateGate1(fixture, learnerCode, session.runInSandbox);
      // 🟡 [CORE LOGIC] Gate 2 hanya setelah Gate 1 lulus (Requirement 3.1, 3.7).
      gate2 = gate1.passed
        ? await evaluateGate2(fixture, learnerCode, session.runInSandbox, deps.scan)
        : { gate: 2, passed: false, reason: 'gate1-failed', cases: [], evaluated: false, mode: 'dynamic' };
    } finally {
      session.teardown();
    }
  }

  if (!(gate1.passed && gate2.passed)) {
    return { gate1, gate2, diff: null, receipt: null };
  }

  const diff = buildDiff(fixture.originalSource, learnerCode);
  const built = await buildReceipt(fixture, learnerCode, gate1, gate2);
  const receipt = { ...built, timestamp: deps.now().toISOString() };
  return { gate1, gate2, diff, receipt };
}

/** Entry point publik untuk UI misi. */
export function runRuwatan(fixture: MissionFixture, learnerCode: string): Promise<RunRuwatanResult> {
  return runRuwatanWithDeps(fixture, learnerCode, defaultDeps);
}
