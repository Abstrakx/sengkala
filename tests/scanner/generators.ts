// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Task 1.2: generator fast-check untuk property test scanner (Property 1-9, lihat design.md Testing Strategy).
// WHY: generator hanya menghasilkan string sumber statis. Tidak ada kode yang dieksekusi di sini,
// jadi aturan Zero Server RCE tetap terjaga. Nama variabel diberi prefix (`v_`, `n_`) agar tidak bentrok
// dengan kata kunci JS, parameter tetap (`target`, `source`, `key`, `db`, `input`) maupun noise.

import fc from "fast-check";

export type CurseKind = "tuyul" | "santet" | "banaspati" | "genderuwo";

/** Tiga bentuk snippet per curse: rentan, ditambal (guarded), dan dihapus (source/sink dibuang). */
export interface CurseSnippet {
  curse: CurseKind;
  vulnerable: string;
  patched: string;
  deleted: string;
}

// ---------------------------------------------------------------------------
// Variable names, re-assignment chains, noise
// ---------------------------------------------------------------------------

/** Identifier aman: prefix `v_` mencegah kata cadangan dan bentrokan dengan nama tetap. */
export const variableName: fc.Arbitrary<string> = fc
  .stringMatching(/^[a-z][a-z0-9]{0,6}$/)
  .map((s) => `v_${s}`);

/** Nama parameter untuk fungsi merge, dipisah dari `v_` agar tidak bentrok dengan chain. */
const paramName: fc.Arbitrary<string> = fc.stringMatching(/^[a-z][a-z0-9]{0,5}$/).map((s) => `p_${s}`);

export interface ReassignmentChain {
  /** Nama unik berurutan; nama pertama menerima nilai source, nama terakhir dipakai di sink. */
  names: string[];
  /** Jenis deklarasi per nama (`const` atau `let`). */
  kinds: Array<"const" | "let">;
}

/** Rantai re-assignment `const a = src; const b = a; ...` dengan 1..5 hop dan nama unik. */
export const reassignmentChain: fc.Arbitrary<ReassignmentChain> = fc
  .uniqueArray(variableName, { minLength: 1, maxLength: 5 })
  .chain((names) =>
    fc
      .array(fc.constantFrom<"const" | "let">("const", "let"), { minLength: names.length, maxLength: names.length })
      .map((kinds) => ({ names, kinds })),
  );

/** Render rantai menjadi baris statement; `seed` adalah ekspresi source untuk hop pertama. */
export function renderChain(chain: ReassignmentChain, seed: string): { lines: string[]; last: string } {
  const lines = chain.names.map((name, i) => {
    const init = i === 0 ? seed : chain.names[i - 1];
    return `${chain.kinds[i]} ${name} = ${init};`;
  });
  return { lines, last: chain.names[chain.names.length - 1] };
}

/** Statement noise berisi literal saja, tidak pernah menyentuh source maupun sink. */
export const noiseStatement: fc.Arbitrary<string> = fc
  .tuple(
    fc.stringMatching(/^[a-z][a-z0-9]{0,5}$/).map((s) => `n_${s}`),
    fc.oneof(
      fc.integer({ min: 0, max: 999 }).map(String),
      fc.stringMatching(/^[a-z ]{0,8}$/).map((s) => JSON.stringify(s)),
      fc.constant("[1, 2, 3]"),
      fc.constant("{ a: 1 }"),
      fc.constant("null"),
    ),
    fc.constantFrom("const", "let"),
  )
  .map(([name, value, kind]) => `${kind} ${name} = ${value};`);

/** 0..3 noise statement; nama bisa berulang antar statement, jadi digabung lewat indeks agar `const` tidak duplikat. */
export const noiseBlock: fc.Arbitrary<string[]> = fc
  .array(noiseStatement, { minLength: 0, maxLength: 3 })
  .map((stmts) => stmts.map((s, i) => s.replace(/^(const|let) n_/, `$1 n${i}_`)));

interface Wrapper {
  before: string[];
  after: string[];
}

const wrapper: fc.Arbitrary<Wrapper> = fc.record({ before: noiseBlock, after: noiseBlock }).map(({ before, after }) => ({
  before,
  // Noise "after" diberi offset indeks supaya tidak bentrok nama dengan noise "before".
  after: after.map((s) => s.replace(/^(const|let) n(\d+)_/, (_m, k, i) => `${k} m${i}_`)),
}));

function fnBody(name: string, params: string, w: Wrapper, core: string[], tail = "return;"): string {
  const body = [...w.before, ...core, ...w.after, tail].map((l) => `  ${l}`);
  return `function ${name}(${params}) {\n${body.join("\n")}\n}\n`;
}

// ---------------------------------------------------------------------------
// Tuyul (CWE-79)
// ---------------------------------------------------------------------------

const TUYUL_SOURCES = ["location.search", "document.URL", "window.location.hash"] as const;
type TuyulSink = "html" | "innerHTML" | "write";

function tuyulSink(kind: TuyulSink, v: string, safe: boolean): string {
  if (kind === "html") return safe ? `$('#out').text(${v});` : `$('#out').html(${v});`;
  if (kind === "innerHTML") {
    return safe
      ? `document.getElementById('out').textContent = ${v};`
      : `document.getElementById('out').innerHTML = ${v};`;
  }
  return safe ? `document.body.append(document.createTextNode(${v}));` : `document.write(${v});`;
}

export const tuyulSnippet: fc.Arbitrary<CurseSnippet> = fc
  .record({
    fn: variableName,
    chain: reassignmentChain,
    source: fc.constantFrom(...TUYUL_SOURCES),
    sink: fc.constantFrom<TuyulSink>("html", "innerHTML", "write"),
    w: wrapper,
  })
  .map(({ fn, chain, source, sink, w }) => {
    const { lines, last } = renderChain(chain, source);
    return {
      curse: "tuyul" as const,
      vulnerable: fnBody(fn, "", w, [...lines, tuyulSink(sink, last, false)]),
      patched: fnBody(fn, "", w, [...lines, tuyulSink(sink, last, true)]),
      // Deleted: source dan sink dibuang, hanya noise dan cangkang fungsi yang tersisa.
      deleted: fnBody(fn, "", w, []),
    };
  });

// ---------------------------------------------------------------------------
// Santet (CWE-95)
// ---------------------------------------------------------------------------

type SantetSink = "eval" | "newFunction";

export const santetSnippet: fc.Arbitrary<CurseSnippet> = fc
  .record({
    fn: variableName,
    chain: reassignmentChain,
    sink: fc.constantFrom<SantetSink>("eval", "newFunction"),
    w: wrapper,
  })
  .map(({ fn, chain, sink, w }) => {
    // Parameter `input` adalah nilai non-literal yang menjadi taint source.
    const { lines, last } = renderChain(chain, "input");
    const bad = sink === "eval" ? `return eval(${last});` : `return new Function(${last})();`;
    const good = `return JSON.parse(${last});`;
    return {
      curse: "santet" as const,
      vulnerable: fnBody(fn, "input", w, [...lines, bad], ""),
      patched: fnBody(fn, "input", w, [...lines, good], ""),
      deleted: fnBody(fn, "input", w, []),
    };
  });

// ---------------------------------------------------------------------------
// Banaspati (CWE-89)
// ---------------------------------------------------------------------------

const SQL_PREFIXES = [
  "SELECT * FROM users WHERE id = ",
  "UPDATE users SET name = ",
  "DELETE FROM posts WHERE id = ",
  "INSERT INTO logs VALUES ",
] as const;

export const banaspatiSnippet: fc.Arbitrary<CurseSnippet> = fc
  .record({
    fn: variableName,
    chain: reassignmentChain,
    prefix: fc.constantFrom(...SQL_PREFIXES),
    style: fc.constantFrom<"template" | "concat">("template", "concat"),
    w: wrapper,
  })
  .map(({ fn, chain, prefix, style, w }) => {
    const { lines, last } = renderChain(chain, "id");
    const query = style === "template" ? `\`${prefix}\${${last}}\`` : `"${prefix}" + ${last}`;
    return {
      curse: "banaspati" as const,
      vulnerable: fnBody(fn, "db, id", w, [...lines, `return db.query(${query});`], ""),
      // Patched: query berparameter, nilai tidak pernah masuk ke string SQL.
      patched: fnBody(fn, "db, id", w, [...lines, `return db.query("${prefix}?", [${last}]);`], ""),
      deleted: fnBody(fn, "db, id", w, []),
    };
  });

// ---------------------------------------------------------------------------
// Genderuwo (CWE-1321)
// ---------------------------------------------------------------------------

type MergeGuard = "blocklist" | "hasOwnAllowlist" | "protoOnly";

function mergeGuardLine(kind: MergeGuard): string {
  switch (kind) {
    case "blocklist":
      return `if (key === "__proto__" || key === "constructor" || key === "prototype") continue;`;
    case "hasOwnAllowlist":
      return `if (!Object.hasOwn(source, key) || !ALLOWED.includes(key)) continue;`;
    case "protoOnly":
      return `if (key === "__proto__") continue;`;
  }
}

export const genderuwoSnippet: fc.Arbitrary<CurseSnippet> = fc
  .record({
    fn: variableName,
    target: paramName,
    source: paramName,
    guard: fc.constantFrom<MergeGuard>("blocklist", "hasOwnAllowlist", "protoOnly"),
    loop: fc.constantFrom<"in" | "keys">("in", "keys"),
    w: wrapper,
  })
  .filter(({ target, source }) => target !== source)
  .map(({ fn, target, source, guard, loop, w }) => {
    const header = loop === "in" ? `for (const key in ${source}) {` : `for (const key of Object.keys(${source})) {`;
    const assign = `${target}[key] = ${source}[key];`;
    // Scanner hanya menandai merge yang rekursif (memanggil dirinya sendiri), jadi cabang objek wajib ada.
    const recurse = [
      `  if (typeof ${source}[key] === "object" && ${source}[key] !== null) {`,
      `    ${fn}(${target}[key], ${source}[key]);`,
      "  } else {",
      `    ${assign}`,
      "  }",
    ];
    const loopCode = (guarded: boolean) => [header, ...(guarded ? [`  ${mergeGuardLine(guard)}`] : []), ...recurse, "}"];
    const prelude = guard === "hasOwnAllowlist" ? ["const ALLOWED = ['theme', 'lang'];"] : [];
    const params = `${target}, ${source}`;
    const wrap = (core: string[]) => `${prelude.join("\n")}${prelude.length ? "\n" : ""}${fnBody(fn, params, w, core, `return ${target};`)}`;
    return {
      curse: "genderuwo" as const,
      vulnerable: wrap(loopCode(false)),
      patched: wrap(loopCode(true)),
      // Deleted: loop merge dibuang seluruhnya, bukan diberi guard.
      deleted: wrap([]),
    };
  });

/** Snippet dari salah satu dari empat curse. */
export const curseSnippet: fc.Arbitrary<CurseSnippet> = fc.oneof(
  tuyulSnippet,
  santetSnippet,
  banaspatiSnippet,
  genderuwoSnippet,
);

/** Semua string valid dari curseSnippet (vulnerable, patched, deleted) untuk Property 5-8. */
export const validSnippetSource: fc.Arbitrary<string> = curseSnippet.chain((s) =>
  fc.constantFrom(s.vulnerable, s.patched, s.deleted),
);

// ---------------------------------------------------------------------------
// Corruption: truncation, token deletion, token substitution (Property 6, 7)
// ---------------------------------------------------------------------------

const TOKEN_RE = /\w+|[^\s\w]/g;
const SUBSTITUTES = ["(", ")", "{", "}", "[", "]", ";", ",", "=", "=>", "`", "'", '"', "@@", "#", "function", "const"] as const;

/** Potong pada offset karakter acak (0..panjang). */
export function truncate(code: string, ratio: number): string {
  return code.slice(0, Math.floor(code.length * ratio));
}

function tokenSpans(code: string): Array<{ start: number; end: number }> {
  return Array.from(code.matchAll(TOKEN_RE), (m) => ({ start: m.index ?? 0, end: (m.index ?? 0) + m[0].length }));
}

/** Hapus satu token pada indeks (modulo jumlah token). */
export function deleteToken(code: string, pick: number): string {
  const spans = tokenSpans(code);
  if (spans.length === 0) return code;
  const { start, end } = spans[pick % spans.length];
  return code.slice(0, start) + code.slice(end);
}

/** Ganti satu token dengan token lain (sering menghasilkan sintaks tidak valid). */
export function substituteToken(code: string, pick: number, replacement: string): string {
  const spans = tokenSpans(code);
  if (spans.length === 0) return code;
  const { start, end } = spans[pick % spans.length];
  return code.slice(0, start) + replacement + code.slice(end);
}

/** Merusak snippet valid apa pun lewat salah satu dari tiga strategi korupsi. */
export function corrupt(valid: fc.Arbitrary<string>): fc.Arbitrary<string> {
  return valid.chain((code) =>
    fc.oneof(
      fc.double({ min: 0, max: 1, noNaN: true }).map((r) => truncate(code, r)),
      fc.nat({ max: 10_000 }).map((n) => deleteToken(code, n)),
      fc.tuple(fc.nat({ max: 10_000 }), fc.constantFrom(...SUBSTITUTES)).map(([n, r]) => substituteToken(code, n, r)),
    ),
  );
}

/** Snippet yang mungkin tidak valid, turunan dari semua generator curse. */
export const corruptedSnippet: fc.Arbitrary<string> = corrupt(validSnippetSource);

/** String ASCII printable acak (0x20..0x7e) tanpa hubungan dengan sintaks valid. */
export const printableAscii: fc.Arbitrary<string> = fc.string({ unit: "grapheme-ascii", minLength: 0, maxLength: 200 });

/** Gabungan untuk Property 6 dan 7: valid, rusak, atau acak. */
export const anySource: fc.Arbitrary<string> = fc.oneof(validSnippetSource, corruptedSnippet, printableAscii);
