// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Kontrak publik Dual-Gate Ruwatan Harness (lihat .kiro/specs/ruwatan-harness/design.md).
// File ini hanya berisi tipe; tidak ada eksekusi kode learner di sini (Zero Server RCE).

import type { CurseFinding, ParseWarning, ScanResult } from "@/lib/scanner";

// Re-export agar gate2/astSinkCheck cukup mengimpor dari satu modul kontrak.
export type { CurseFinding, ParseWarning, ScanResult };

/** Nomor gerbang: 1 = Functional Check, 2 = Exploit Check. */
export type GateNumber = 1 | 2;

/** Hasil satu Benign_Case atau Exploit_Payload di dalam Sandbox_Frame. */
export interface CaseOutcome {
  caseId: string;
  passed: boolean;
  actual?: unknown;
  expected?: unknown;
  errorMessage?: string;
  /** Hanya untuk kasus Exploit_Payload. */
  markerObserved?: boolean;
}

/**
 * Hasil evaluasi satu gerbang.
 * 🟡 [CORE LOGIC - ENGINE & PEDAGOGY] `evaluated: false` hanya valid untuk Gate 2
 * ketika Gate 1 gagal (Requirement 3.7); `mode: 'static'` menandai Static Ritual
 * agar UI tidak mengklaim kode dieksekusi padahal tidak (Requirement 10.2).
 */
export interface GateResult {
  gate: GateNumber;
  passed: boolean;
  /** Contoh: "timeout", "no-functional-code", "exploit-payload-succeeded", "ast-sink-finding", "ok". */
  reason: string;
  cases: CaseOutcome[];
  evaluated: boolean;
  mode: "dynamic" | "static";
  astWarning?: { message: string; line: number; column: number } | null;
}

export interface DiffLine {
  line: string;
  marker: "added" | "removed" | "unchanged";
}

/** Bukti verifikasi JSON-serializable; hanya dibuat bila kedua gerbang lulus. */
export interface VerificationReceipt {
  missionId: string;
  cwe: string;
  gate1: GateResult;
  gate2: GateResult;
  /** ISO 8601. */
  timestamp: string;
  /** SHA-256 hex dari learnerCode. */
  learnerCodeHash: string;
}

export interface BenignCase {
  id: string;
  /** Diserialisasi menjadi instruksi postMessage; dijalankan hanya di iframe sandbox. */
  run: (learnerCode: string) => unknown;
  expected: unknown;
}

export interface ExploitPayload {
  id: string;
  cwe: string;
  /** Token unik yang dicari harness untuk mendeteksi exploit berhasil. */
  marker: string;
  run: (learnerCode: string) => unknown;
}

export interface MissionFixture {
  missionId: string;
  cwe: string;
  /** Sama dengan CurseKind scanner. */
  curse: "tuyul" | "santet" | "banaspati" | "genderuwo";
  /** Nilai selain 'javascript' / 'jquery' diarahkan ke Static Ritual mode. */
  language: "javascript" | "jquery" | (string & {});
  originalSource: string;
  /** Contoh: 'Object.hasOwn' | 'hasOwnProperty' | '.text()' | 'JSON.parse'. */
  requiredGuard?: string;
  benignCases: BenignCase[];
  exploitPayloads: ExploitPayload[];
  referencePatch: string;
}

export interface RunRuwatanResult {
  gate1: GateResult;
  gate2: GateResult;
  /** null kecuali kedua gerbang lulus. */
  diff: DiffLine[] | null;
  /** null kecuali kedua gerbang lulus. */
  receipt: VerificationReceipt | null;
}

/**
 * Entry point tunggal verifikasi Ruwatan (diimplementasikan di `./runRuwatan`).
 * Alur: pilih mode -> Gate 1 -> (jika lulus) Gate 2 -> diff + receipt.
 */
export type RunRuwatan = (
  fixture: MissionFixture,
  learnerCode: string,
) => Promise<RunRuwatanResult>;
