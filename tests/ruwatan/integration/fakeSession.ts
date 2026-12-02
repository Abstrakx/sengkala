// 🟢 [PLUMBING / TS HELPERS / TESTS]
// TEST-ONLY fake sandbox session. jsdom tidak memuat/menjalankan skrip srcdoc iframe dan
// tidak punya semantik sandbox (origin opaque, CSP), jadi sesi asli tidak bisa diuji di sini.
//
// Fake ini meniru kontrak SandboxSession dan skrip di dalam frame (buildSrcdoc):
// instruksi kasus diserialisasi lalu dijalankan lewat `new Function` DI FILE TES SAJA
// (tidak pernah di src/), dengan try/catch dan deteksi marker yang sama.
//
// Catatan realm: vitest menyalin properti window jsdom ke globalThis Node, tetapi skrip
// inline yang ditambahkan fixture ke DOM berjalan di realm window jsdom ASLI. Maka
// `window` yang diberikan ke instruksi harus window asli itu, agar state seperti
// window.__rwArgs / __rwFn / __rwPwn terlihat oleh kedua sisi.
//
// 🔴 [CRITICAL - SECURITY & SANDBOX] Ini BUKAN isolasi: parent/top/document tetap
// terjangkau. Hanya untuk fixture terkurasi milik repo, bukan kode pengguna.

import type { SandboxInstruction, SandboxOutcome, SandboxSession } from '@/lib/ruwatan/sandbox';

/** Ambil window realm jsdom asli lewat skrip inline (bukan globalThis vitest). */
function getScriptRealmWindow(): Window {
  const holder = document as unknown as { __rwRealWin?: Window };
  if (!holder.__rwRealWin) {
    const s = document.createElement('script');
    s.textContent = 'document.__rwRealWin = window;';
    document.documentElement.appendChild(s);
    s.remove();
  }
  if (!holder.__rwRealWin) throw new Error('jsdom runScripts is disabled; fake session cannot run');
  return holder.__rwRealWin;
}

export function createFakeSession(): SandboxSession {
  let tornDown = false;
  const frame = document.createElement('iframe');
  const realWin = getScriptRealmWindow();
  return {
    runToken: 'fake-token',
    frame,
    teardown() {
      tornDown = true;
    },
    async runInSandbox(instruction: SandboxInstruction): Promise<SandboxOutcome> {
      if (tornDown) return { timedOut: false, errorMessage: 'sandbox-terminated' };
      let value: unknown;
      try {
        // Test-only dynamic execution of curated fixture instructions (lihat header).
        value = new Function('window', instruction.instruction)(realWin);
      } catch (e) {
        return { timedOut: false, errorMessage: String(e instanceof Error ? e.message : e) };
      }
      const outcome: SandboxOutcome = { timedOut: false, result: value };
      if (instruction.kind === 'exploit') {
        let text = '';
        try {
          text = typeof value === 'string' ? value : JSON.stringify(value);
        } catch {
          text = '';
        }
        outcome.markerObserved =
          typeof instruction.marker === 'string' &&
          instruction.marker.length > 0 &&
          String(text).includes(instruction.marker);
      }
      return outcome;
    },
  };
}
