// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Mission_Fixture Banaspati (CWE-89, SQL dirangkai dari input).
//
// 🔴 [CRITICAL - SECURITY & SANDBOX]
// `run` harus mandiri (diserialisasi via toString) dan hanya berjalan di iframe sandbox.
// Database adalah tiruan lokal di dalam frame (tanpa koneksi, tanpa jaringan). Payload
// dianggap berhasil bila, setelah semua literal string dibuang dari teks SQL, masih ada
// kata kunci OR, tanda komentar, atau titik koma: artinya bentuk query berubah. Query
// berparameter maupun escape kutip yang benar tidak memunculkan marker.

import { babBanaspati } from "@/missions/bab-03-banaspati";
import type { MissionFixture } from "../types";

const CWE = "CWE-89";
const MARKER_OR_DASH = "BANASPATI_INJECTED_OR_DASH_2f91";
const MARKER_OR_QUOTE = "BANASPATI_INJECTED_OR_QUOTE_a67c";

export const banaspatiLoginFixture: MissionFixture = {
  missionId: babBanaspati.id,
  cwe: CWE,
  curse: "banaspati",
  language: babBanaspati.language,
  originalSource: babBanaspati.vulnerableCode,
  referencePatch: babBanaspati.referencePatch,
  benignCases: [
    {
      id: "banaspati-benign-valid-login",
      expected: 1,
      run: (learnerCode: string) => {
        const users = [{ name: "budi", pass: "rahasia" }];
        const db = {
          query: (sql: string, params?: unknown) => {
            let values: unknown[] | null = null;
            if (Array.isArray(params)) {
              values = params;
            } else {
              const m = /name = '((?:[^']|'')*)' AND pass = '((?:[^']|'')*)'$/.exec(sql);
              if (m) values = [m[1].replace(/''/g, "'"), m[2].replace(/''/g, "'")];
            }
            if (!values) return [];
            return users.filter((u) => u.name === values[0] && u.pass === values[1]);
          },
        };
        const s = document.createElement("script");
        s.textContent = "window.__rwFn = (function () {" + learnerCode + "\nreturn login;})();";
        document.documentElement.appendChild(s);
        s.remove();
        const rows = (window as unknown as Record<string, unknown>).__rwFn as (d: unknown, u: string, p: string) => unknown;
        return (rows(db, "budi", "rahasia") as unknown[]).length;
      },
    },
    {
      id: "banaspati-benign-wrong-password",
      expected: 0,
      run: (learnerCode: string) => {
        const users = [{ name: "budi", pass: "rahasia" }];
        const db = {
          query: (sql: string, params?: unknown) => {
            let values: unknown[] | null = null;
            if (Array.isArray(params)) {
              values = params;
            } else {
              const m = /name = '((?:[^']|'')*)' AND pass = '((?:[^']|'')*)'$/.exec(sql);
              if (m) values = [m[1].replace(/''/g, "'"), m[2].replace(/''/g, "'")];
            }
            if (!values) return [];
            return users.filter((u) => u.name === values[0] && u.pass === values[1]);
          },
        };
        const s = document.createElement("script");
        s.textContent = "window.__rwFn = (function () {" + learnerCode + "\nreturn login;})();";
        document.documentElement.appendChild(s);
        s.remove();
        const rows = (window as unknown as Record<string, unknown>).__rwFn as (d: unknown, u: string, p: string) => unknown;
        return (rows(db, "budi", "salah") as unknown[]).length;
      },
    },
  ],
  exploitPayloads: [
    {
      id: "banaspati-exploit-or-comment",
      cwe: CWE,
      marker: MARKER_OR_DASH,
      run: (learnerCode: string) => {
        let sqlText = "";
        const db = {
          query: (sql: string) => {
            sqlText = String(sql);
            return [];
          },
        };
        const s = document.createElement("script");
        s.textContent = "window.__rwFn = (function () {" + learnerCode + "\nreturn login;})();";
        document.documentElement.appendChild(s);
        s.remove();
        const login = (window as unknown as Record<string, unknown>).__rwFn as (d: unknown, u: string, p: string) => unknown;
        try {
          login(db, "' OR 1=1 --", "x");
        } catch {
          // Penolakan input = payload dinetralkan.
        }
        const shape = sqlText.replace(/'(?:[^']|'')*'/g, "''");
        return /\bOR\b|--|;/i.test(shape) ? "BANASPATI_INJECTED_OR_DASH_2f91" : "intact";
      },
    },
    {
      id: "banaspati-exploit-or-quote",
      cwe: CWE,
      marker: MARKER_OR_QUOTE,
      run: (learnerCode: string) => {
        let sqlText = "";
        const db = {
          query: (sql: string) => {
            sqlText = String(sql);
            return [];
          },
        };
        const s = document.createElement("script");
        s.textContent = "window.__rwFn = (function () {" + learnerCode + "\nreturn login;})();";
        document.documentElement.appendChild(s);
        s.remove();
        const login = (window as unknown as Record<string, unknown>).__rwFn as (d: unknown, u: string, p: string) => unknown;
        try {
          login(db, "x' OR 'a'='a", "x");
        } catch {
          // Penolakan input = payload dinetralkan.
        }
        const shape = sqlText.replace(/'(?:[^']|'')*'/g, "''");
        return /\bOR\b|--|;/i.test(shape) ? "BANASPATI_INJECTED_OR_QUOTE_a67c" : "intact";
      },
    },
  ],
};
