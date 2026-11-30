import type { DefUseGraph, RuleHit } from "../internal";
import { hitsFor, isDynamicRoot, isRoot } from "./paths";

// 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
// Banaspati (CWE-89): teks SQL (SELECT/INSERT/UPDATE/DELETE) dirangkai dengan + atau template literal
// dari nilai non-literal lalu dikirim ke call mirip query. Placeholder + argumen params terpisah = cleansed.

const CWE = "CWE-89";

/** Detect SQL built from dynamic values, plus parameterized queries. */
export function detectBanaspati(graph: DefUseGraph): RuleHit[] {
  return [
    ...hitsFor(graph, "banaspati", CWE, "sql", "cursed", isDynamicRoot),
    ...hitsFor(graph, "banaspati", CWE, "sql-param", "cleansed", isRoot),
  ];
}
