// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Generator fast-check untuk property test Ruwatan Harness
// (lihat .kiro/specs/ruwatan-harness/design.md, bagian Testing Strategy).
// Semua generator murni: tidak ada eksekusi kode learner, tidak ada iframe nyata.

import fc from "fast-check";
import type {
  BenignCase,
  ExploitPayload,
  MissionFixture,
} from "@/lib/ruwatan/types";
import type {
  CurseFinding,
  CurseKind,
  ParseWarning,
  RajahEdge,
  RajahGraphData,
  RajahNode,
  ScanResult,
} from "@/lib/scanner/types";

/** Batas Execution_Timeout harness (Requirement 2.1). */
export const EXECUTION_TIMEOUT_MS = 1500;

const CURSES: readonly CurseKind[] = ["tuyul", "santet", "banaspati", "genderuwo"];

const CWE_BY_CURSE: Record<CurseKind, string> = {
  tuyul: "CWE-1321",
  santet: "CWE-502",
  banaspati: "CWE-79",
  genderuwo: "CWE-89",
};

export const curseArb: fc.Arbitrary<CurseKind> = fc.constantFrom(...CURSES);

export const cweArb: fc.Arbitrary<string> = fc
  .integer({ min: 1, max: 1999 })
  .map((n) => `CWE-${n}`);

/** Identifier pendek dan aman (tanpa spasi) untuk id/marker. */
const idArb = fc.stringMatching(/^[a-z][a-z0-9_-]{2,10}$/);

/** Nilai JSON-safe agar `expected`/`actual` aman untuk structural equality & postMessage. */
export const jsonValueArb: fc.Arbitrary<unknown> = fc.jsonValue();

// ---------------------------------------------------------------------------
// MissionFixture
// ---------------------------------------------------------------------------

/**
 * Generator Benign_Case. `run` hanyalah stub deterministik (mengembalikan
 * `expected`); fixture nyata diserialisasi ke iframe, test PBT memakai
 * respons sandbox hasil mock (lihat `sandboxResponseArb`).
 */
export const benignCaseArb: fc.Arbitrary<BenignCase> = fc
  .record({ id: idArb, expected: jsonValueArb })
  .map(({ id, expected }) => ({ id, expected, run: () => expected }));

export const exploitPayloadArb: fc.Arbitrary<ExploitPayload> = fc
  .record({ id: idArb, cwe: cweArb, marker: idArb.map((m) => `PWNED_${m}`) })
  .map(({ id, cwe, marker }) => ({ id, cwe, marker, run: () => marker }));

const uniqueById = <T extends { id: string }>(items: T[]): T[] => {
  const seen = new Set<string>();
  return items.filter((item) => (seen.has(item.id) ? false : (seen.add(item.id), true)));
};

export const GUARDS = ["Object.hasOwn", "hasOwnProperty", ".text()", "JSON.parse"] as const;

/** Source multi-baris non-kosong (tanpa baris kosong ujung) untuk field source fixture. */
const sourceLinesArb = fc
  .array(fc.stringMatching(/^[ a-zA-Z0-9_().;=+'{}\[\]-]{1,30}$/), { minLength: 1, maxLength: 8 })
  .map((lines) => lines.join("\n"));

/** Opsi untuk membatasi bentuk fixture yang dihasilkan. */
export interface MissionFixtureOptions {
  /** Paksa bahasa (default: acak, JS/jQuery lebih sering). */
  language?: MissionFixture["language"];
}

/**
 * Generator MissionFixture dengan jumlah/isi Benign_Case dan Exploit_Payload acak.
 * Selalu >= 1 kasus tiap jenis dan id unik per daftar, agar properti
 * "dieksekusi tepat satu kali" (Property 7, 12) terdefinisi.
 */
export const missionFixtureArb = (
  options: MissionFixtureOptions = {},
): fc.Arbitrary<MissionFixture> =>
  fc
    .record({
      missionId: idArb.map((s) => `bab-${s}`),
      curse: curseArb,
      cwe: cweArb,
      language: options.language
        ? fc.constant(options.language)
        : fc.constantFrom<MissionFixture["language"]>(
            "javascript",
            "jquery",
            "javascript",
            "jquery",
            "php",
            "python",
          ),
      originalSource: sourceLinesArb,
      referencePatch: sourceLinesArb,
      requiredGuard: fc.option(fc.constantFrom(...GUARDS), { nil: undefined }),
      benignCases: fc.array(benignCaseArb, { minLength: 1, maxLength: 6 }).map(uniqueById),
      exploitPayloads: fc.array(exploitPayloadArb, { minLength: 1, maxLength: 6 }).map(uniqueById),
    })
    .map((f) => {
      const fixture: MissionFixture = {
        missionId: f.missionId,
        cwe: f.cwe,
        curse: f.curse,
        language: f.language,
        originalSource: f.originalSource,
        benignCases: f.benignCases,
        exploitPayloads: f.exploitPayloads,
        referencePatch: f.referencePatch,
      };
      if (f.requiredGuard !== undefined) fixture.requiredGuard = f.requiredGuard;
      return fixture;
    });

/** Fixture yang pasti diarahkan ke mode dinamis (javascript/jquery). */
export const dynamicFixtureArb: fc.Arbitrary<MissionFixture> = fc
  .constantFrom<MissionFixture["language"]>("javascript", "jquery")
  .chain((language) => missionFixtureArb({ language }));

/** Fixture non-JS yang pasti diarahkan ke Static Ritual (Property 23). */
export const staticFixtureArb: fc.Arbitrary<MissionFixture> = fc
  .constantFrom<MissionFixture["language"]>("php", "python", "ruby", "go")
  .chain((language) => missionFixtureArb({ language }));

// ---------------------------------------------------------------------------
// Mocked Sandbox_Frame responses
// ---------------------------------------------------------------------------

/** Respons sukses; `delayMs` selalu < 1500 sehingga timeout tidak boleh terpicu (Property 5). */
export interface SandboxSuccessResponse {
  kind: "success";
  delayMs: number;
  result: unknown;
  markerObserved: boolean;
}

/** Frame tidak pernah membalas; harness harus gagal dengan `reason: 'timeout'` (Property 4). */
export interface SandboxTimeoutResponse {
  kind: "timeout";
}

/** Frame melaporkan uncaught error (Property 10). */
export interface SandboxErrorResponse {
  kind: "error";
  delayMs: number;
  message: string;
}

export type SandboxResponse =
  | SandboxSuccessResponse
  | SandboxTimeoutResponse
  | SandboxErrorResponse;

/** Delay yang masih "tepat waktu": [0, 1499] ms. */
export const onTimeDelayArb: fc.Arbitrary<number> = fc.integer({
  min: 0,
  max: EXECUTION_TIMEOUT_MS - 1,
});

/** Delay yang melewati batas: >= 1500 ms (setara dengan tidak ada respons). */
export const lateDelayArb: fc.Arbitrary<number> = fc.integer({
  min: EXECUTION_TIMEOUT_MS,
  max: EXECUTION_TIMEOUT_MS * 4,
});

export const sandboxSuccessArb: fc.Arbitrary<SandboxSuccessResponse> = fc.record({
  kind: fc.constant("success" as const),
  delayMs: onTimeDelayArb,
  result: jsonValueArb,
  markerObserved: fc.boolean(),
});

export const sandboxTimeoutArb: fc.Arbitrary<SandboxTimeoutResponse> = fc.constant({
  kind: "timeout" as const,
});

export const sandboxErrorArb: fc.Arbitrary<SandboxErrorResponse> = fc.record({
  kind: fc.constant("error" as const),
  delayMs: onTimeDelayArb,
  message: fc.string({ minLength: 1, maxLength: 40 }),
});

export const sandboxResponseArb: fc.Arbitrary<SandboxResponse> = fc.oneof(
  { weight: 5, arbitrary: sandboxSuccessArb },
  { weight: 1, arbitrary: sandboxTimeoutArb },
  { weight: 1, arbitrary: sandboxErrorArb },
);

/** Urutan respons mock, satu per case yang dijalankan harness. */
export const sandboxResponseSequenceArb = (
  options: { minLength?: number; maxLength?: number } = {},
): fc.Arbitrary<SandboxResponse[]> =>
  fc.array(sandboxResponseArb, {
    minLength: options.minLength ?? 1,
    maxLength: options.maxLength ?? 12,
  });

/** Urutan yang semuanya sukses tepat waktu (jalur Gate 1/2 lulus). */
export const successOnlySequenceArb = (
  options: { minLength?: number; maxLength?: number } = {},
): fc.Arbitrary<SandboxSuccessResponse[]> =>
  fc.array(sandboxSuccessArb, {
    minLength: options.minLength ?? 1,
    maxLength: options.maxLength ?? 12,
  });

// ---------------------------------------------------------------------------
// ScanResult (kompatibel dengan src/lib/scanner/types.ts)
// ---------------------------------------------------------------------------

export const parseWarningArb: fc.Arbitrary<ParseWarning> = fc.record({
  message: fc.string({ minLength: 1, maxLength: 60 }),
  line: fc.integer({ min: 1, max: 500 }),
  column: fc.integer({ min: 0, max: 200 }),
});

const findingArb = (curse: fc.Arbitrary<CurseKind>): fc.Arbitrary<CurseFinding> =>
  fc
    .record({
      curse,
      pathLength: fc.integer({ min: 2, max: 5 }),
      uid: fc.nat({ max: 9999 }),
    })
    .map(({ curse: c, pathLength, uid }) => {
      const pathNodeIds = Array.from({ length: pathLength }, (_, i) => `n${uid}-${i}`);
      return {
        curse: c,
        cwe: CWE_BY_CURSE[c],
        sourceNodeId: pathNodeIds[0],
        sinkNodeId: pathNodeIds[pathNodeIds.length - 1],
        pathNodeIds,
      };
    });

const graphFromFindings = (
  findings: CurseFinding[],
  lineNumbers: number[],
): RajahGraphData => {
  const ids = Array.from(new Set(findings.flatMap((f) => f.pathNodeIds)));
  const nodes: RajahNode[] = ids.map((id, i) => ({
    id,
    kind: "transform",
    status: "cursed",
    label: id,
    lineNumber: lineNumbers[i % lineNumbers.length] ?? 1,
  }));
  const edges: RajahEdge[] = findings.flatMap((f) =>
    f.pathNodeIds.slice(1).map((target, i) => ({
      id: `${f.pathNodeIds[i]}->${target}`,
      source: f.pathNodeIds[i],
      target,
      status: "cursed" as const,
    })),
  );
  return { nodes, edges };
};

/**
 * Generator ScanResult dengan kontrol atas apa yang ada:
 * - `warning`: ada atau tidak
 * - `findings`: kosong, tidak cocok curse misi, atau mengandung curse misi
 * Dipakai Property 14 dan 15 (mock `scan()`).
 */
export const scanResultArb = (
  missionCurse: fc.Arbitrary<CurseKind> = curseArb,
): fc.Arbitrary<{ result: ScanResult; missionCurse: CurseKind; hasMatchingFinding: boolean }> =>
  fc
    .record({
      missionCurse,
      warning: fc.option(parseWarningArb, { nil: null }),
      lines: fc.array(fc.integer({ min: 1, max: 500 }), { minLength: 1, maxLength: 5 }),
      otherCount: fc.integer({ min: 0, max: 3 }),
      includeMatching: fc.boolean(),
    })
    .chain(({ missionCurse: mc, warning, lines, otherCount, includeMatching }) => {
      const otherCurse = fc.constantFrom(...CURSES.filter((c) => c !== mc));
      return fc
        .record({
          others: fc.array(findingArb(otherCurse), {
            minLength: otherCount,
            maxLength: otherCount,
          }),
          matching: findingArb(fc.constant(mc)),
        })
        .map(({ others, matching }) => {
          // Awalan unik per kelompok agar id node tidak bertabrakan antar finding.
          const prefixed = [
            ...others.map((f, i) => reprefix(f, `o${i}`)),
            ...(includeMatching ? [reprefix(matching, "m")] : []),
          ];
          const result: ScanResult = {
            graph: warning ? { nodes: [], edges: [] } : graphFromFindings(prefixed, lines),
            findings: warning ? [] : prefixed,
            warning,
          };
          return {
            result,
            missionCurse: mc,
            hasMatchingFinding: !warning && includeMatching,
          };
        });
    });

function reprefix(f: CurseFinding, prefix: string): CurseFinding {
  const pathNodeIds = f.pathNodeIds.map((id) => `${prefix}-${id}`);
  return {
    ...f,
    sourceNodeId: pathNodeIds[0],
    sinkNodeId: pathNodeIds[pathNodeIds.length - 1],
    pathNodeIds,
  };
}

/** ScanResult bersih: tanpa warning dan tanpa finding (AST sink check lulus tanpa guard). */
export const cleanScanResult = (): ScanResult => ({
  graph: { nodes: [], edges: [] },
  findings: [],
  warning: null,
});

// ---------------------------------------------------------------------------
// Multi-line source string pairs (diff / patch round-trip, Property 16, 19, 20)
// ---------------------------------------------------------------------------

/** Satu baris source; sengaja menyertakan baris kosong dan indentasi. */
export const sourceLineArb: fc.Arbitrary<string> = fc.oneof(
  { weight: 4, arbitrary: fc.stringMatching(/^[ a-zA-Z0-9_().;=+'{}\[\]-]{1,30}$/) },
  { weight: 1, arbitrary: fc.constant("") },
);

/** String multi-baris dengan pemisah "\n" (>= 1 baris). */
export const multiLineSourceArb: fc.Arbitrary<string> = fc
  .array(sourceLineArb, { minLength: 1, maxLength: 15 })
  .map((lines) => lines.join("\n"));

/** Pasangan [original, patched] independen. */
export const sourcePairArb: fc.Arbitrary<[string, string]> = fc.tuple(
  multiLineSourceArb,
  multiLineSourceArb,
);

/**
 * Pasangan yang saling terkait: `patched` diturunkan dari `original` lewat
 * hapus/ubah/sisip baris, sehingga diff berisi campuran added/removed/unchanged.
 */
export const relatedSourcePairArb: fc.Arbitrary<[string, string]> = fc
  .record({
    base: fc.array(sourceLineArb, { minLength: 1, maxLength: 15 }),
    edits: fc.array(
      fc.record({
        index: fc.nat({ max: 20 }),
        op: fc.constantFrom("delete" as const, "replace" as const, "insert" as const),
        text: sourceLineArb,
      }),
      { maxLength: 6 },
    ),
  })
  .map(({ base, edits }) => {
    const patched = [...base];
    for (const { index, op, text } of edits) {
      const i = patched.length === 0 ? 0 : index % (patched.length + (op === "insert" ? 1 : 0));
      if (op === "delete" && patched.length > 1) patched.splice(i, 1);
      else if (op === "replace" && patched.length > 0) patched[i] = text;
      else if (op === "insert") patched.splice(i, 0, text);
    }
    return [base.join("\n"), patched.join("\n")] as [string, string];
  });

// ---------------------------------------------------------------------------
// Learner_Code yang secara fungsional kosong (Property 9)
// ---------------------------------------------------------------------------

/** Kosong, hanya whitespace, atau hanya komentar JS (line/block). */
export const functionallyEmptyCodeArb: fc.Arbitrary<string> = fc.oneof(
  fc.constant(""),
  fc.stringMatching(/^[ \t\r\n]{1,20}$/),
  fc
    .array(fc.stringMatching(/^[a-zA-Z0-9 ]{0,20}$/), { minLength: 1, maxLength: 4 })
    .map((parts) => parts.map((p) => `// ${p}`).join("\n")),
  fc
    .stringMatching(/^[a-zA-Z0-9 \n]{0,30}$/)
    .map((body) => `/* ${body} */`),
);
