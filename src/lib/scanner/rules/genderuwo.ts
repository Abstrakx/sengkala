import type { DefUseGraph, RuleHit } from "../internal";
import { hitsFor, isRoot } from "./paths";

// 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
// Genderuwo (CWE-1321): merge rekursif menyalin source[key] ke target[key] tanpa menjaga
// __proto__, constructor, prototype (atau allowlist). Loop yang dijaga = cleansed.

const CWE = "CWE-1321";

/** Detect unguarded recursive merges, plus guarded ones. */
export function detectGenderuwo(graph: DefUseGraph): RuleHit[] {
  return hitsFor(graph, "genderuwo", CWE, "merge-assign", (guarded) => (guarded ? "cleansed" : "cursed"), isRoot);
}
