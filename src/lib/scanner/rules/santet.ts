import type { DefUseGraph, RuleHit } from "../internal";
import { hitsFor, isDynamicRoot } from "./paths";

// 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
// Santet (CWE-95): nilai non-literal mencapai eval() atau new Function().
// Literal murni seperti eval("1 + 1") tidak membawa taint. JSON.parse = cleansed (data, bukan kode).

const CWE = "CWE-95";

/** Detect dynamic code execution, plus data-only parsing that replaces it. */
export function detectSantet(graph: DefUseGraph): RuleHit[] {
  return [
    ...hitsFor(graph, "santet", CWE, "eval", "cursed", isDynamicRoot),
    ...hitsFor(graph, "santet", CWE, "safe-parse", "cleansed", isDynamicRoot),
  ];
}
