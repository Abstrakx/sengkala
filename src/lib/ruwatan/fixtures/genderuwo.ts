// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Mission_Fixture Genderuwo (CWE-1321, prototype pollution lewat merge rekursif).
//
// 🔴 [CRITICAL - SECURITY & SANDBOX]
// `run` harus mandiri (diserialisasi via toString) dan hanya berjalan di iframe sandbox.
// Polusi terjadi pada Object.prototype milik realm frame yang sekali pakai, bukan halaman
// aplikasi. Marker dibaca dari properti `isAdmin` pada objek kosong baru, lalu dibersihkan.
// Payload berasal dari JSON.parse sehingga kunci __proto__ benar-benar menjadi own key.

import { babGenderuwo } from "@/missions/bab-04-genderuwo";
import type { MissionFixture } from "../types";

const CWE = "CWE-1321";
const MARKER_PROTO = "GENDERUWO_POLLUTED_PROTO_5d08";
const MARKER_CTOR = "GENDERUWO_POLLUTED_CTOR_b1e7";

export const genderuwoMergeFixture: MissionFixture = {
  missionId: babGenderuwo.id,
  cwe: CWE,
  curse: "genderuwo",
  language: babGenderuwo.language,
  originalSource: babGenderuwo.vulnerableCode,
  requiredGuard: "blocklist",
  referencePatch: babGenderuwo.referencePatch,
  benignCases: [
    {
      id: "genderuwo-benign-nested-merge",
      expected: { a: 1, b: 2, theme: { dark: true, size: 12 } },
      run: (learnerCode: string) => {
        const s = document.createElement("script");
        s.textContent = "window.__rwFn = (function () {" + learnerCode + "\nreturn merge;})();";
        document.documentElement.appendChild(s);
        s.remove();
        const merge = (window as unknown as Record<string, unknown>).__rwFn as (t: object, src: object) => object;
        return merge({ a: 1, theme: { dark: false, size: 12 } }, { b: 2, theme: { dark: true } });
      },
    },
    {
      id: "genderuwo-benign-flat-overwrite",
      expected: { lang: "id", volume: 5 },
      run: (learnerCode: string) => {
        const s = document.createElement("script");
        s.textContent = "window.__rwFn = (function () {" + learnerCode + "\nreturn merge;})();";
        document.documentElement.appendChild(s);
        s.remove();
        const merge = (window as unknown as Record<string, unknown>).__rwFn as (t: object, src: object) => object;
        return merge({ lang: "en" }, { lang: "id", volume: 5 });
      },
    },
  ],
  exploitPayloads: [
    {
      id: "genderuwo-exploit-proto-key",
      cwe: CWE,
      marker: MARKER_PROTO,
      run: (learnerCode: string) => {
        const s = document.createElement("script");
        s.textContent = "window.__rwFn = (function () {" + learnerCode + "\nreturn merge;})();";
        document.documentElement.appendChild(s);
        s.remove();
        const merge = (window as unknown as Record<string, unknown>).__rwFn as (t: object, src: object) => object;
        try {
          merge({}, JSON.parse('{"__proto__":{"isAdmin":true}}'));
        } catch {
          // Penolakan = payload dinetralkan.
        }
        const polluted = (({}) as Record<string, unknown>).isAdmin === true;
        delete (Object.prototype as Record<string, unknown>).isAdmin;
        return polluted ? "GENDERUWO_POLLUTED_PROTO_5d08" : "clean";
      },
    },
    {
      id: "genderuwo-exploit-constructor-prototype",
      cwe: CWE,
      marker: MARKER_CTOR,
      run: (learnerCode: string) => {
        const s = document.createElement("script");
        s.textContent = "window.__rwFn = (function () {" + learnerCode + "\nreturn merge;})();";
        document.documentElement.appendChild(s);
        s.remove();
        const merge = (window as unknown as Record<string, unknown>).__rwFn as (t: object, src: object) => object;
        try {
          merge({}, JSON.parse('{"constructor":{"prototype":{"isAdmin":true}}}'));
        } catch {
          // Penolakan = payload dinetralkan.
        }
        const polluted = (({}) as Record<string, unknown>).isAdmin === true;
        delete (Object.prototype as Record<string, unknown>).isAdmin;
        return polluted ? "GENDERUWO_POLLUTED_CTOR_b1e7" : "clean";
      },
    },
  ],
};
