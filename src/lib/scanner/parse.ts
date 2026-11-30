import { parse as babelParse } from "@babel/parser";
import type { ParseWarning } from "./types";

// 🔴 [CRITICAL - SECURITY & SANDBOX]
// Hanya mem-parse menjadi AST. Kode learner tidak pernah dieksekusi di sini (Zero Server RCE).

export type ParsedFile = ReturnType<typeof babelParse>;

export type ParseOutcome = { ok: true; ast: ParsedFile } | { ok: false; warning: ParseWarning };

interface BabelSyntaxError {
  message?: unknown;
  loc?: { line?: unknown; column?: unknown };
}

function toWarning(error: unknown): ParseWarning {
  const e = (typeof error === "object" && error !== null ? error : {}) as BabelSyntaxError;
  const line = typeof e.loc?.line === "number" && e.loc.line >= 1 ? e.loc.line : 1;
  const column = typeof e.loc?.column === "number" && e.loc.column >= 0 ? e.loc.column : 0;
  const message = typeof e.message === "string" && e.message.length > 0 ? e.message : "Unable to parse code";
  return { message, line, column };
}

/** Parse JS, JSX or TypeScript. Never throws: syntax errors become a `ParseWarning`. */
export function parse(sourceCode: string): ParseOutcome {
  try {
    const ast = babelParse(sourceCode, {
      sourceType: "module",
      plugins: ["typescript", "jsx"],
    });
    return { ok: true, ast };
  } catch (error) {
    return { ok: false, warning: toWarning(error) };
  }
}
