// 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
// Pembuat Verification_Receipt Dual-Gate Ruwatan (Requirement 6.2, 6.5).
// Hanya dipanggil oleh runRuwatan() setelah gate1.passed && gate2.passed.

import type { GateResult, MissionFixture, VerificationReceipt } from "./types";

/**
 * Hash SHA-256 (hex huruf kecil) dari teks UTF-8.
 *
 * 🔴 [CRITICAL - SECURITY & SANDBOX] `crypto.subtle` hanya tersedia di secure
 * context (HTTPS/localhost). Jika tidak ada, kita melempar error eksplisit
 * alih-alih membuat receipt tanpa hash, karena hash adalah bukti integritas
 * kode learner yang diverifikasi.
 */
async function sha256Hex(text: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle || typeof subtle.digest !== "function") {
    throw new Error(
      "Cannot build Verification Receipt: crypto.subtle is unavailable. " +
        "SHA-256 hashing requires a secure context (HTTPS or localhost).",
    );
  }
  const digest = await subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

/**
 * Membangun Verification_Receipt JSON-serializable.
 *
 * Alur: hash learnerCode (SHA-256) -> stempel waktu ISO 8601 -> gabungkan
 * missionId, cwe, dan kedua GateResult. Bersifat async karena
 * `crypto.subtle.digest` mengembalikan Promise.
 *
 * @throws Error deskriptif bila `crypto.subtle` tidak tersedia.
 */
export async function buildReceipt(
  fixture: MissionFixture,
  learnerCode: string,
  gate1: GateResult,
  gate2: GateResult,
): Promise<VerificationReceipt> {
  const learnerCodeHash = await sha256Hex(learnerCode);
  return {
    missionId: fixture.missionId,
    cwe: fixture.cwe,
    gate1,
    gate2,
    timestamp: new Date().toISOString(),
    learnerCodeHash,
  };
}
