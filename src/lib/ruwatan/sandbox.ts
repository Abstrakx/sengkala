/**
 * Sandbox Runner: menjalankan Learner_Code hanya di iframe sekali pakai sisi klien.
 *
 * Alur: createSandboxSession() -> buat runToken (crypto.getRandomValues) -> pasang SATU
 * listener `message` -> tambahkan iframe srcdoc (sandbox="allow-scripts") -> tunggu load.
 * session.runInSandbox(instruction) mengirim postMessage dan menunggu balasan maksimal
 * 1500ms. session.teardown() melepas frame, listener, dan semua timer.
 */

/** Batas waktu eksekusi per case (Requirement 2.1). */
export const EXECUTION_TIMEOUT_MS = 1500;

export type SandboxCaseKind = 'benign' | 'exploit';

export interface SandboxInstruction {
  caseId: string;
  kind: SandboxCaseKind;
  /** Badan fungsi JS (sudah dirangkai harness dari fixture + Learner_Code), dijalankan di dalam frame. */
  instruction: string;
  /** Hanya untuk exploit: token penanda yang dicari di output frame. */
  marker?: string;
}

export interface SandboxOutcome {
  result?: unknown;
  markerObserved?: boolean;
  timedOut: boolean;
  errorMessage?: string;
}

export interface SandboxSession {
  readonly runToken: string;
  readonly frame: HTMLIFrameElement;
  runInSandbox(instruction: SandboxInstruction): Promise<SandboxOutcome>;
  teardown(): void;
}

/** Error khusus kegagalan membuat frame, dibedakan dari GateResult gagal (Requirement 9.5). */
export class SandboxCreationError extends Error {
  readonly code = 'sandbox-creation-failed';
  constructor(message: string, options?: { cause?: unknown }) {
    super(message);
    this.name = 'SandboxCreationError';
    if (options && 'cause' in options) {
      (this as { cause?: unknown }).cause = options.cause;
    }
  }
}

interface PendingCaseRun {
  runToken: string;
  caseId: string;
  timeoutHandle: ReturnType<typeof setTimeout>;
  resolve: (outcome: SandboxOutcome) => void;
}

/** 🔴 [CRITICAL - SECURITY & SANDBOX] Token acak per run; mencegah pesan lama/palsu menentukan hasil gate. */
function generateRunToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * 🔴 [CRITICAL - SECURITY & SANDBOX]
 * Dokumen srcdoc dibuat sekali per frame. CSP `default-src 'none'` memblokir seluruh
 * jaringan dari dalam frame (Requirement 1.6); hanya inline script yang diizinkan.
 * Instruksi dijalankan lewat elemen <script> sementara (bukan pemanggilan eval di modul
 * harness), dan dibungkus try/catch sehingga error dilaporkan sebagai {error}.
 * runToken dimasukkan sebagai literal JSON yang di-escape agar `</script>` tidak lolos.
 */
function buildSrcdoc(runToken: string): string {
  const tokenLiteral = JSON.stringify(runToken).replace(/</g, '\\u003c');
  const script = `
(function () {
  var TOKEN = ${tokenLiteral};
  function post(msg) {
    msg.runToken = TOKEN;
    try { parent.postMessage(msg, '*'); }
    catch (e) { parent.postMessage({ runToken: TOKEN, caseId: msg.caseId, error: 'unserializable-result' }, '*'); }
  }
  var current = null;
  window.addEventListener('error', function (ev) {
    if (current) { var id = current; current = null; post({ caseId: id, error: String(ev.message || 'script-error') }); }
  });
  window.addEventListener('message', function (ev) {
    var d = ev.data;
    if (!d || d.runToken !== TOKEN || typeof d.instruction !== 'string') return;
    var caseId = d.caseId;
    current = caseId;
    window.__sengkalaOut = undefined;
    var s = document.createElement('script');
    s.textContent =
      'try { window.__sengkalaOut = { v: (function () {' + d.instruction + '\\n})() }; }' +
      ' catch (e) { window.__sengkalaOut = { e: String(e && e.message ? e.message : e) }; }';
    document.documentElement.appendChild(s);
    s.parentNode.removeChild(s);
    var out = window.__sengkalaOut;
    if (current !== caseId) return; // error event sudah melaporkan
    current = null;
    if (!out) { post({ caseId: caseId, error: 'no-output' }); return; }
    if (out.e !== undefined) { post({ caseId: caseId, error: out.e }); return; }
    var reply = { caseId: caseId, result: out.v };
    if (d.kind === 'exploit') {
      var text;
      try { text = typeof out.v === 'string' ? out.v : JSON.stringify(out.v); } catch (e) { text = ''; }
      reply.markerObserved = typeof d.marker === 'string' && d.marker.length > 0 && String(text).indexOf(d.marker) !== -1;
    }
    post(reply);
  });
  parent.postMessage({ runToken: TOKEN, ready: true }, '*');
})();`;
  return `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'"></head><body><script>${script}</script></body></html>`;
}

/**
 * Membuat sesi sandbox baru (frame + token baru) untuk satu run (Requirement 1.7).
 * Melempar SandboxCreationError bila frame gagal dibuat; sumber daya sudah dibersihkan.
 */
export async function createSandboxSession(): Promise<SandboxSession> {
  const runToken = generateRunToken();
  const pending = new Map<string, PendingCaseRun>();
  let frame: HTMLIFrameElement | null = null;
  let tornDown = false;
  let markReady: (() => void) | null = null;

  /**
   * 🔴 [CRITICAL - SECURITY & SANDBOX] Satu-satunya listener. Buang pesan jika sumbernya
   * bukan contentWindow frame ini ATAU runToken berbeda (Requirement 1.4, 8.2, 8.3).
   * Respons terlambat (entry pending sudah dihapus) juga diabaikan.
   */
  const onMessage = (event: MessageEvent): void => {
    if (!frame || event.source !== frame.contentWindow) return;
    const data = event.data as
      | { runToken?: unknown; caseId?: unknown; ready?: unknown; result?: unknown; markerObserved?: unknown; error?: unknown }
      | null;
    if (!data || typeof data !== 'object' || data.runToken !== runToken) return;

    if (data.ready === true) {
      markReady?.();
      return;
    }
    if (typeof data.caseId !== 'string') return;
    const entry = pending.get(data.caseId);
    if (!entry || entry.runToken !== runToken) return;

    clearTimeout(entry.timeoutHandle);
    pending.delete(data.caseId);
    if (typeof data.error === 'string') {
      entry.resolve({ timedOut: false, errorMessage: data.error });
    } else {
      entry.resolve({
        timedOut: false,
        result: data.result,
        markerObserved: typeof data.markerObserved === 'boolean' ? data.markerObserved : undefined,
      });
    }
  };

  /** Idempoten: hapus frame, lepas listener, bersihkan timer, selesaikan pending sebagai timeout. */
  const teardown = (): void => {
    if (tornDown) return;
    tornDown = true;
    window.removeEventListener('message', onMessage);
    for (const entry of pending.values()) {
      clearTimeout(entry.timeoutHandle);
      entry.resolve({ timedOut: false, errorMessage: 'sandbox-terminated' });
    }
    pending.clear();
    frame?.remove();
    frame = null;
  };

  try {
    window.addEventListener('message', onMessage);
    const created = document.createElement('iframe');
    // 🔴 [CRITICAL - SECURITY & SANDBOX] allow-scripts SAJA; tanpa allow-same-origin
    // frame berorigin opaque sehingga tidak bisa menjangkau window.parent / DOM / storage.
    created.setAttribute('sandbox', 'allow-scripts');
    created.setAttribute('aria-hidden', 'true');
    created.tabIndex = -1;
    created.style.display = 'none';
    created.srcdoc = buildSrcdoc(runToken);
    frame = created;

    const ready = new Promise<void>((resolve, reject) => {
      markReady = resolve;
      created.addEventListener('error', () => reject(new Error('frame-load-error')), { once: true });
    });
    document.body.appendChild(created);
    await ready;
  } catch (err) {
    teardown();
    throw new SandboxCreationError('Failed to create sandbox frame', { cause: err });
  }

  const currentFrame = frame as HTMLIFrameElement;

  const runInSandbox = (instruction: SandboxInstruction): Promise<SandboxOutcome> =>
    new Promise<SandboxOutcome>((resolve) => {
      if (tornDown || !frame || !frame.contentWindow) {
        resolve({ timedOut: false, errorMessage: 'sandbox-terminated' });
        return;
      }
      if (pending.has(instruction.caseId)) {
        resolve({ timedOut: false, errorMessage: 'duplicate-case-id' });
        return;
      }
      // Timer per case; dihapus saat respons datang. Saat timeout, frame (mungkin loop tak
      // berujung) dibuang total dan respons susulan otomatis ditolak karena listener lepas.
      const timeoutHandle = setTimeout(() => {
        if (!pending.delete(instruction.caseId)) return;
        resolve({ timedOut: true });
        teardown();
      }, EXECUTION_TIMEOUT_MS);
      pending.set(instruction.caseId, { runToken, caseId: instruction.caseId, timeoutHandle, resolve });
      try {
        // targetOrigin '*' wajib: frame beropaque origin ("null"). Aman karena hanya
        // berisi instruksi harness dan runToken, tanpa secret.
        frame.contentWindow.postMessage({ runToken, ...instruction }, '*');
      } catch (err) {
        clearTimeout(timeoutHandle);
        pending.delete(instruction.caseId);
        resolve({ timedOut: false, errorMessage: err instanceof Error ? err.message : 'post-failed' });
      }
    });

  return { runToken, frame: currentFrame, runInSandbox, teardown };
}
