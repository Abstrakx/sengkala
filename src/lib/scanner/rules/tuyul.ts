import type { DefUseGraph, RuleHit } from "../internal";
import { hitsFor, isUntrusted } from "./paths";

// 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
// Tuyul (CWE-79): input tak tepercaya (location.*, document.URL, req.query) mencapai
// .html(), innerHTML, insertAdjacentHTML, atau document.write(). Jalur ke .text()/textContent = cleansed.

const CWE = "CWE-79";

/** Detect DOM XSS paths, plus text-only paths that are already protected. */
export function detectTuyul(graph: DefUseGraph): RuleHit[] {
  return [
    ...hitsFor(graph, "tuyul", CWE, "html", "cursed", isUntrusted),
    ...hitsFor(graph, "tuyul", CWE, "text", "cleansed", isUntrusted),
  ];
}
