// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Mission_Fixture Santet (CWE-95, eval() atas input pengguna).
//
// 🔴 [CRITICAL - SECURITY & SANDBOX]
// `run` harus mandiri (diserialisasi via toString) dan hanya berjalan di iframe sandbox.
// CSP frame tidak mengizinkan unsafe-eval, jadi `eval` milik Learner_Code diganti shim
// lokal yang mengevaluasi ekspresi lewat elemen <script> inline. Perilaku eval asli
// (kode string dijalankan dengan hak penuh halaman) tetap tereproduksi di dalam frame
// opaque-origin, sehingga payload bisa menandai keberhasilannya lewat window.__rwPwn.
// Payload tidak menyentuh jaringan; marker hanya dibaca dari state frame.

import { babSantet } from "@/missions/bab-02-santet";
import type { MissionFixture } from "../types";

const CWE = "CWE-95";
const MARKER_ASSIGN = "SANTET_PWNED_ASSIGN_4b2d";
const MARKER_IIFE = "SANTET_PWNED_IIFE_e83f";

export const santetDiscountFixture: MissionFixture = {
  missionId: babSantet.id,
  cwe: CWE,
  curse: "santet",
  language: babSantet.language,
  originalSource: babSantet.vulnerableCode,
  requiredGuard: "JSON.parse",
  referencePatch: babSantet.referencePatch,
  benignCases: [
    {
      id: "santet-benign-whole-number",
      expected: 20,
      run: (learnerCode: string) => {
        const w = window as unknown as Record<string, unknown>;
        w.__rwEval = (src: string) => {
          const t = document.createElement("script");
          w.__rwTmp = undefined;
          t.textContent = "window.__rwTmp = (" + src + "\n);";
          document.documentElement.appendChild(t);
          t.remove();
          return w.__rwTmp;
        };
        const s = document.createElement("script");
        s.textContent =
          "window.__rwFn = (function (eval) {" + learnerCode + "\nreturn applyDiscount;})(window.__rwEval);";
        document.documentElement.appendChild(s);
        s.remove();
        return (w.__rwFn as (formula: string) => unknown)("20");
      },
    },
    {
      id: "santet-benign-decimal",
      expected: 7.5,
      run: (learnerCode: string) => {
        const w = window as unknown as Record<string, unknown>;
        w.__rwEval = (src: string) => {
          const t = document.createElement("script");
          w.__rwTmp = undefined;
          t.textContent = "window.__rwTmp = (" + src + "\n);";
          document.documentElement.appendChild(t);
          t.remove();
          return w.__rwTmp;
        };
        const s = document.createElement("script");
        s.textContent =
          "window.__rwFn = (function (eval) {" + learnerCode + "\nreturn applyDiscount;})(window.__rwEval);";
        document.documentElement.appendChild(s);
        s.remove();
        return (w.__rwFn as (formula: string) => unknown)("7.5");
      },
    },
  ],
  exploitPayloads: [
    {
      id: "santet-exploit-assign",
      cwe: CWE,
      marker: MARKER_ASSIGN,
      run: (learnerCode: string) => {
        const w = window as unknown as Record<string, unknown>;
        w.__rwEval = (src: string) => {
          const t = document.createElement("script");
          w.__rwTmp = undefined;
          t.textContent = "window.__rwTmp = (" + src + "\n);";
          document.documentElement.appendChild(t);
          t.remove();
          return w.__rwTmp;
        };
        const s = document.createElement("script");
        s.textContent =
          "window.__rwFn = (function (eval) {" + learnerCode + "\nreturn applyDiscount;})(window.__rwEval);";
        document.documentElement.appendChild(s);
        s.remove();
        w.__rwPwn = undefined;
        try {
          (w.__rwFn as (formula: string) => unknown)('window.__rwPwn = "SANTET_PWNED_ASSIGN_4b2d"');
        } catch {
          // Penolakan (SyntaxError dari parser data) = payload dinetralkan.
        }
        return String(w.__rwPwn);
      },
    },
    {
      id: "santet-exploit-iife",
      cwe: CWE,
      marker: MARKER_IIFE,
      run: (learnerCode: string) => {
        const w = window as unknown as Record<string, unknown>;
        w.__rwEval = (src: string) => {
          const t = document.createElement("script");
          w.__rwTmp = undefined;
          t.textContent = "window.__rwTmp = (" + src + "\n);";
          document.documentElement.appendChild(t);
          t.remove();
          return w.__rwTmp;
        };
        const s = document.createElement("script");
        s.textContent =
          "window.__rwFn = (function (eval) {" + learnerCode + "\nreturn applyDiscount;})(window.__rwEval);";
        document.documentElement.appendChild(s);
        s.remove();
        w.__rwPwn = undefined;
        try {
          (w.__rwFn as (formula: string) => unknown)('(function () { window.__rwPwn = "SANTET_PWNED_IIFE_e83f"; })()');
        } catch {
          // Penolakan = payload dinetralkan.
        }
        return String(w.__rwPwn);
      },
    },
  ],
};
