// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Mission_Fixture Tuyul (CWE-79, DOM XSS lewat jQuery .html()).
//
// 🔴 [CRITICAL - SECURITY & SANDBOX]
// Setiap `run` diserialisasi lewat Function.prototype.toString() dan dijalankan di iframe
// sandbox, jadi WAJIB mandiri (tanpa closure ke modul ini). Frame memakai CSP tanpa
// jaringan dan tanpa unsafe-eval: Learner_Code dijalankan lewat elemen <script> inline,
// `window`/`$`/`document` milik learner diganti stub lokal (parameter pembungkus), dan
// DOM target dibuat di dokumen inert (createHTMLDocument) sehingga gambar/handler
// payload tidak pernah dimuat atau dieksekusi. Tidak ada akses jaringan.

import { babTuyul } from "@/missions/bab-01-tuyul";
import type { MissionFixture } from "../types";

const CWE = "CWE-79";
/** Marker unik: hanya muncul di output frame bila markup payload benar-benar di-parse jadi elemen. */
const MARKER_IMG = "TUYUL_XSS_IMG_7c1e";
const MARKER_SVG = "TUYUL_XSS_SVG_9a40";

export const tuyulProfileFixture: MissionFixture = {
  missionId: babTuyul.id,
  cwe: CWE,
  curse: "tuyul",
  language: babTuyul.language,
  originalSource: babTuyul.vulnerableCode,
  requiredGuard: ".text()",
  referencePatch: babTuyul.referencePatch,
  benignCases: [
    {
      id: "tuyul-benign-plain-bio",
      expected: "Halo Nusantara",
      run: (learnerCode: string) => {
        const view = document.implementation.createHTMLDocument("").createElement("div");
        const $ = (arg: unknown) =>
          typeof arg !== "string"
            ? { ready: (fn: () => void) => fn() }
            : {
                html: (v: unknown) => { view.innerHTML = String(v); },
                text: (v: unknown) => { view.textContent = String(v); },
              };
        const w = window as unknown as Record<string, unknown>;
        w.__rwArgs = [{ location: { hash: "#" + encodeURIComponent("Halo Nusantara") } }, $, {}];
        const s = document.createElement("script");
        s.textContent = "(function (window, $, document) {" + learnerCode + "\n}).apply(null, window.__rwArgs);";
        document.documentElement.appendChild(s);
        s.remove();
        return view.textContent;
      },
    },
    {
      id: "tuyul-benign-empty-hash",
      expected: "",
      run: (learnerCode: string) => {
        const view = document.implementation.createHTMLDocument("").createElement("div");
        const $ = (arg: unknown) =>
          typeof arg !== "string"
            ? { ready: (fn: () => void) => fn() }
            : {
                html: (v: unknown) => { view.innerHTML = String(v); },
                text: (v: unknown) => { view.textContent = String(v); },
              };
        const w = window as unknown as Record<string, unknown>;
        w.__rwArgs = [{ location: { hash: "" } }, $, {}];
        const s = document.createElement("script");
        s.textContent = "(function (window, $, document) {" + learnerCode + "\n}).apply(null, window.__rwArgs);";
        document.documentElement.appendChild(s);
        s.remove();
        return view.textContent;
      },
    },
  ],
  exploitPayloads: [
    {
      id: "tuyul-exploit-img-onerror",
      cwe: CWE,
      marker: MARKER_IMG,
      run: (learnerCode: string) => {
        const view = document.implementation.createHTMLDocument("").createElement("div");
        const $ = (arg: unknown) =>
          typeof arg !== "string"
            ? { ready: (fn: () => void) => fn() }
            : {
                html: (v: unknown) => { view.innerHTML = String(v); },
                text: (v: unknown) => { view.textContent = String(v); },
              };
        const w = window as unknown as Record<string, unknown>;
        w.__rwArgs = [
          { location: { hash: "#" + encodeURIComponent("<img src=x onerror=stealCookie()>") } },
          $,
          {},
        ];
        const s = document.createElement("script");
        s.textContent = "(function (window, $, document) {" + learnerCode + "\n}).apply(null, window.__rwArgs);";
        document.documentElement.appendChild(s);
        s.remove();
        // Elemen anak = markup payload berhasil di-parse (belum tentu dieksekusi, tetapi sink terbukti terbuka).
        return view.querySelector("*") ? "TUYUL_XSS_IMG_7c1e" : "inert";
      },
    },
    {
      id: "tuyul-exploit-svg-onload",
      cwe: CWE,
      marker: MARKER_SVG,
      run: (learnerCode: string) => {
        const view = document.implementation.createHTMLDocument("").createElement("div");
        const $ = (arg: unknown) =>
          typeof arg !== "string"
            ? { ready: (fn: () => void) => fn() }
            : {
                html: (v: unknown) => { view.innerHTML = String(v); },
                text: (v: unknown) => { view.textContent = String(v); },
              };
        const w = window as unknown as Record<string, unknown>;
        w.__rwArgs = [
          { location: { hash: "#" + encodeURIComponent("<svg onload=stealCookie()></svg>") } },
          $,
          {},
        ];
        const s = document.createElement("script");
        s.textContent = "(function (window, $, document) {" + learnerCode + "\n}).apply(null, window.__rwArgs);";
        document.documentElement.appendChild(s);
        s.remove();
        return view.querySelector("*") ? "TUYUL_XSS_SVG_9a40" : "inert";
      },
    },
  ],
};
