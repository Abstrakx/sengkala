import { buildGraph } from "./buildGraph";
import type { Rule } from "./internal";
import { parse } from "./parse";
import { detectBanaspati } from "./rules/banaspati";
import { detectGenderuwo } from "./rules/genderuwo";
import { detectSantet } from "./rules/santet";
import { detectTuyul } from "./rules/tuyul";
import { trace } from "./trace";
import type { ScanResult } from "./types";

// 🔴 [CRITICAL - SECURITY & SANDBOX]
// Analisis statis murni: tidak ada eval, new Function, vm, atau child_process. Tidak pernah melempar error,
// jadi bug di satu rule tidak bisa membuat UI misi crash.

// 🟢 [PLUMBING] Daftar rule dibangun saat scan() dipanggil (bukan saat load modul) agar vi.mock/vi.spyOn
// pada modul rule tetap berlaku di test.
function getRules(): readonly Rule[] {
  return [detectTuyul, detectSantet, detectBanaspati, detectGenderuwo];
}

function emptyResult(warning: ScanResult["warning"]): ScanResult {
  return { graph: { nodes: [], edges: [] }, findings: [], warning };
}

/**
 * Scan source code for the four Kitab Primbon curses.
 * Pure and deterministic: the same input always gives the same result, and it never throws.
 */
export function scan(sourceCode: string): ScanResult {
  if (sourceCode === "") return emptyResult(null);

  const parsed = parse(sourceCode);
  if (!parsed.ok) return emptyResult(parsed.warning);

  try {
    const defUse = trace(parsed.ast, sourceCode);
    const hits = getRules().flatMap((rule) => rule(defUse));
    const { graph, findings } = buildGraph(defUse, hits);
    return { graph, findings, warning: null };
  } catch {
    return emptyResult({ message: "Internal analysis error", line: 1, column: 0 });
  }
}
