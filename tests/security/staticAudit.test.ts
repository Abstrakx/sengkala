import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

// 🟢 [PLUMBING / TS HELPERS / TESTS] Static audit: Requirements 4.1, 4.2, 10.5, 10.6.

const ROOT = path.resolve(__dirname, "..", "..");

function walk(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) out.push(full);
  }
  return out;
}

/**
 * Minimal lexer: removes comments, and optionally blanks string/template
 * contents (quotes are kept) so patterns inside literals or comments
 * never cause false positives.
 */
function sanitize(src: string, blankStrings: boolean): string {
  let out = "";
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    const d = src[i + 1];
    if (c === "/" && d === "/") {
      while (i < n && src[i] !== "\n") i++;
    } else if (c === "/" && d === "*") {
      i += 2;
      while (i < n && !(src[i] === "*" && src[i + 1] === "/")) i++;
      i += 2;
    } else if (c === '"' || c === "'" || c === "`") {
      const q = c;
      out += q;
      i++;
      while (i < n && src[i] !== q) {
        if (src[i] === "\\") {
          if (!blankStrings) out += src[i] + (src[i + 1] ?? "");
          i += 2;
          continue;
        }
        if (!blankStrings) out += src[i];
        i++;
      }
      out += q;
      i++;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

function read(file: string) {
  return fs.readFileSync(file, "utf8");
}

const SERVER_DIRS = [
  "src/lib/summon",
  "src/lib/mentor",
  "src/app/api/summon",
  "src/app/api/mentor",
];
const serverFiles = SERVER_DIRS.flatMap((d) => walk(path.join(ROOT, d)));

describe("static audit: server-side summon/mentor code", () => {
  it("finds files to audit", () => {
    expect(serverFiles.length).toBeGreaterThan(0);
  });

  it("sanitizer ignores comments and string contents", () => {
    const s = 'const a = "eval(x)"; // eval(y)\n/* new Function() */ foo();';
    const t = sanitize(s, true);
    expect(t).not.toMatch(/eval\(|new Function/);
    expect(t).toContain("foo()");
  });

  it("has no eval, new Function, child_process, vm, or dynamic import of non-literals", () => {
    const violations: string[] = [];
    for (const file of serverFiles) {
      const raw = read(file);
      const code = sanitize(raw, true);
      const withStrings = sanitize(raw, false);
      const rel = path.relative(ROOT, file);
      if (/\beval\s*\(/.test(code)) violations.push(`${rel}: eval(`);
      if (/\bnew\s+Function\s*\(/.test(code)) violations.push(`${rel}: new Function(`);
      if (/(?:from\s*|require\s*\(\s*|import\s*\(\s*|import\s+)["'](?:node:)?(?:child_process|vm)["']/.test(withStrings))
        violations.push(`${rel}: child_process/vm import`);
      if (/\bchild_process\b/.test(code)) violations.push(`${rel}: child_process`);
      // Dynamic import: argument must be a plain string literal.
      for (const m of code.matchAll(/\bimport\s*\(\s*([^)\s])/g)) {
        if (m[1] !== '"' && m[1] !== "'") violations.push(`${rel}: dynamic import(non-literal)`);
      }
      // Template-literal import with interpolation is dynamic as well.
      if (/\bimport\s*\(\s*`[^`]*\$\{/.test(withStrings))
        violations.push(`${rel}: dynamic import(template)`);
    }
    expect(violations).toEqual([]);
  });
});

describe("static audit: summon UI", () => {
  it("does not use dangerouslySetInnerHTML", () => {
    const files = [
      ...walk(path.join(ROOT, "src/components/summon")),
      ...walk(path.join(ROOT, "src/app/(hub)/summon")),
    ];
    expect(files.length).toBeGreaterThan(0);
    const bad = files.filter((f) =>
      /dangerouslySetInnerHTML/.test(sanitize(read(f), true)),
    );
    expect(bad.map((f) => path.relative(ROOT, f))).toEqual([]);
  });
});

describe("static audit: .env.example", () => {
  const text = fs.readFileSync(path.join(ROOT, ".env.example"), "utf8");
  const vars = ["LLM_BASE_URL", "LLM_API_KEY", "LLM_MODEL", "GITHUB_TOKEN"];

  it("documents all required variables", () => {
    for (const v of vars) expect(text).toMatch(new RegExp(`^${v}=`, "m"));
  });

  it("contains placeholders only, no real secrets", () => {
    const get = (v: string) => text.match(new RegExp(`^${v}=(.*)$`, "m"))![1].trim();
    expect(get("LLM_API_KEY")).toMatch(/^(your_api_key_here|<.*>|changeme|)$/i);
    expect(get("GITHUB_TOKEN")).toMatch(/^(your_.*|<.*>|changeme|)$/i);
    expect(text).not.toMatch(/sk-[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{20,}|github_pat_/);
  });
});
