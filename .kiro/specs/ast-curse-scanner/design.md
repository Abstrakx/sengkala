# Design Document: AST Curse Scanner & Rajah Taint Graph

## Overview

The AST Curse Scanner is a client-side static analysis engine that parses JavaScript/TypeScript snippets submitted inside Sengkala missions and traces taint flow from untrusted sources (`Tuyul`), unsafe eval (`Santet`), raw SQL string-building (`Banaspati`), and unguarded recursive merges (`Genderuwo`) through to dangerous sinks. It never executes learner-submitted code. It parses the code into an AST with `@babel/parser`, walks it with `@babel/traverse` to build a lightweight data-flow graph, matches that graph against four curse rules, and emits a `RajahGraphData` structure consumed by `@xyflow/react` to render the "Rajah Taint Graph" (source -> transform -> sink nodes, colored by `cursed`/`cleansed` status).

This design implements the **Zero Server RCE Rule**: all analysis described here is pure static AST inspection. No `eval`, `vm`, `child_process`, or dynamic `Function` construction is used by the scanner itself anywhere, including on the server. The scanner runs the same way whether invoked from a browser tab or from a Next.js Server Action/Route Handler, because it only ever reads syntax trees.

## Architecture

```mermaid
flowchart LR
    A[Source Code string] --> Z{Empty string?}
    Z -->|Yes| H0[Empty RajahGraphData, warning null]
    Z -->|No| B[Parser Layer]
    B -->|AST or SyntaxError| C{Parse OK?}
    C -->|No| G[ParseWarning: message/line/column]
    C -->|Yes| D[Taint Tracer]
    D --> E[Curse Rule Engine]
    E --> F[RajahGraphData Builder]
    F --> H[RajahGraphData nodes/edges, warning null]
    H --> I[xyflow React Renderer]
    H0 --> I
    G --> I
```

- **Parser Layer** (`src/lib/scanner/parse.ts`): wraps `@babel/parser` with a fixed plugin set (`typescript`, `jsx`) and a try/catch boundary. Never throws past this layer; returns either the parsed AST or a `ParseWarning { message, line, column }`. An empty-string input is handled one level up in `scan()`, before the parser is invoked at all, and never reaches this layer.
- **Taint Tracer** (`src/lib/scanner/trace.ts`): single `@babel/traverse` pass that builds an in-memory def-use graph: variable declarations/assignments are nodes, and each reference/call argument creates an edge to its declaration site (simple intra-file, intra-scope alias tracking - no cross-module resolution).
- **Curse Rule Engine** (`src/lib/scanner/rules/*.ts`): four independent, pure functions (`detectTuyul`, `detectSantet`, `detectBanaspati`, `detectGenderuwo`), each taking the def-use graph and returning zero or more `CurseFinding` objects. Rules are independent so one rule's regression never masks another's.
- **RajahGraphData Builder** (`src/lib/scanner/buildGraph.ts`): merges findings and the full def-use graph into the final `nodes[]`/`edges[]` shape, assigning `status: 'cursed'` to any node/edge on a finding's path and `'cleansed'` to everything else.
- **UI layer** (existing `@xyflow/react` integration, out of scope for this spec beyond consuming `RajahGraphData`).

All of this runs client-side in the mission editor's browser context per the Zero Server RCE Rule; if a server-rendered preview is ever added, it must call the same pure functions without introducing any dynamic execution.

## Components and Interfaces

```typescript
// src/lib/scanner/types.ts

export type CurseKind = 'tuyul' | 'santet' | 'banaspati' | 'genderuwo';

export type NodeKind = 'source' | 'transform' | 'sink';
export type NodeStatus = 'cursed' | 'cleansed';

export interface RajahNode {
  id: string;
  kind: NodeKind;
  status: NodeStatus;
  label: string;        // short description, e.g. "location.search"
  lineNumber: number;   // 1-indexed, from Babel node.loc.start.line
  curse?: CurseKind;    // set when this node participates in a cursed path
}

export interface RajahEdge {
  id: string;
  source: string;  // RajahNode id
  target: string;  // RajahNode id
  status: NodeStatus;
}

export interface RajahGraphData {
  nodes: RajahNode[];
  edges: RajahEdge[];
}

export interface CurseFinding {
  curse: CurseKind;
  cwe: string;             // e.g. "CWE-79"
  sourceNodeId: string;
  sinkNodeId: string;
  pathNodeIds: string[];   // source -> ... -> sink, inclusive
}

export interface ParseWarning {
  message: string;
  line: number;
  column: number;
}

export interface ScanResult {
  graph: RajahGraphData;       // empty { nodes: [], edges: [] } on parse error or empty input
  findings: CurseFinding[];    // empty on parse error or empty input
  warning: ParseWarning | null; // non-null only on syntax error or unexpected internal error
}

export function scan(sourceCode: string): ScanResult;
```

- `scan()` is the single public entry point used by the mission UI. It is a pure, deterministic function: the same `sourceCode` string always returns a structurally identical `ScanResult` (Requirement 7.3 idempotence) - no I/O, no timers, no `Date.now()`/`Math.random()` in node/edge id generation (ids are derived from a deterministic counter plus AST path, not from randomness), and no exceptions escape it.
- `ScanResult` replaces the earlier `{ status: 'ok' | 'parse-error' }` union with a single flat shape so the UI never has to narrow a discriminated union to find `graph`: a syntax error or an internal error now yields `graph: { nodes: [], edges: [] }`, `findings: []`, and a populated `warning` (Requirement 9.1-9.3, 9.6), while an empty-string input yields the same empty `graph`/`findings` but `warning: null` (Requirement 9.4). A clean non-empty scan yields a populated `graph`/`findings` and `warning: null`.
- Each `detectX(graph: DefUseGraph): CurseFinding[]` rule module is independently unit- and property-testable without going through `scan()`.
- `buildGraph(defUseGraph, findings): RajahGraphData` is pure and independently testable for shape invariants (Property 5 below) regardless of which curses were found.

### Curse Rule Matching Summary

| Curse | CWE | Sources | Sinks | Notes |
|---|---|---|---|---|
| Tuyul | CWE-79 | `location.*`, `document.URL`, function params named per common conventions (`req.query`, `req.params`, `props.*` from untrusted boundaries), generic "unknown input" heuristics | `.html(...)`, `.innerHTML =`, `document.write(...)` | Flags only if a traced def-use edge connects source to sink, including through intermediate `const x = source` re-assignment chains |
| Santet | CWE-95 | any traced variable whose value is not a literal | `eval(...)`, `new Function(...)` | Direct literal arguments (`eval("1+1")`) are not flagged - no taint present |
| Banaspati | CWE-89 | any traced variable | Template literal or `+` concatenation whose resulting string contains a SQL keyword (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) as a static substring, used as a query argument | Static-keyword presence is a heuristic, consistent with mission-grade detection, not a general SQL grammar parser |
| Genderuwo | CWE-1321 | any function parameter used as the source object in a recursive merge/assign loop | assignment target `target[key] = source[key]` inside that loop | Finding suppressed when the loop body contains a guard excluding `__proto__`, `constructor`, or `prototype` (via `if`, `continue`, early `return`, or `Object.hasOwn`/`hasOwnProperty` check on `key`) |

## Data Models

```typescript
// Internal, not exported from the public API surface

interface DefUseNode {
  id: string;
  babelNode: BabelNode;       // retained only for lineNumber + re-inspection within the same pass
  lineNumber: number;
  label: string;
  isLiteral: boolean;
}

interface DefUseEdge {
  fromId: string;
  toId: string;
}

interface DefUseGraph {
  nodes: Map<string, DefUseNode>;
  edges: DefUseEdge[];
  sinkCalls: Array<{ nodeId: string; sinkType: 'html' | 'eval' | 'sql' | 'merge-assign' }>;
}
```

`DefUseGraph` is an internal intermediate representation; it is discarded after `buildGraph()` produces the public `RajahGraphData`. Keeping `babelNode` off the public types avoids ever serializing a Babel AST (which can be large and contains circular parent references) into UI state.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Tuyul detection on tainted DOM sinks

For any generated code snippet where a traced value originating from an untrusted source (`location.search`, `document.URL`, or an untrusted function parameter) flows - directly or through a chain of `const`/`let` re-assignments - into `.html(...)`, `innerHTML =`, or `document.write(...)`, `scan()` SHALL return a `CurseFinding` with `curse: 'tuyul'` and `cwe: 'CWE-79'` whose `pathNodeIds` connects the source node to the sink node.

**Validates: Requirements 2.1**

### Property 2: Santet detection on dynamic code execution

For any generated code snippet where a non-literal traced value flows into `eval(...)` or `new Function(...)`, `scan()` SHALL return a `CurseFinding` with `curse: 'santet'` and `cwe: 'CWE-95'`. For any snippet where only literal values reach `eval`/`new Function`, `scan()` SHALL NOT return a Santet finding.

**Validates: Requirements 2.2**

### Property 3: Banaspati detection on SQL string building

For any generated code snippet where a traced value is concatenated (via template literal or `+`) into a string containing a SQL keyword (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) and that string is passed to a query-like call, `scan()` SHALL return a `CurseFinding` with `curse: 'banaspati'` and `cwe: 'CWE-89'`.

**Validates: Requirements 2.3**

### Property 4: Genderuwo detection gated by guard presence

For any generated recursive merge/assign function operating over an attacker-influenced key, `scan()` SHALL return a `CurseFinding` with `curse: 'genderuwo'` and `cwe: 'CWE-1321'` when the merge loop body contains no guard against `__proto__`, `constructor`, or `prototype`, and SHALL NOT return a Genderuwo finding when such a guard is present on the key.

**Validates: Requirements 2.4**

### Property 5: RajahGraphData structural invariant

For any source code accepted by the parser (valid or trivially empty), the `RajahGraphData` produced by `scan()` SHALL satisfy: every node has a `lineNumber >= 1`, a `kind` in `{source, transform, sink}`, and a `status` in `{cursed, cleansed}`; and every edge's `source` and `target` reference ids that exist in `nodes[]`.

**Validates: Requirements 3.1**

### Property 6: Parse error robustness

For any string input - including random truncations and token corruptions of otherwise-valid snippets - `scan()` SHALL return a well-formed `ScanResult` (never throw an uncaught exception), and whenever `warning` is non-null it SHALL contain a `message`, a `line >= 1` and a `column >= 0` taken from Babel's reported error location, with `graph` equal to `{ nodes: [], edges: [] }` and `findings` equal to `[]`.

**Validates: Requirements 1.1, 9.1, 9.2, 9.3, 9.6**

### Property 7: Scan determinism (idempotence)

For any source code string, calling `scan()` on it twice in succession SHALL produce two `ScanResult` values with structurally identical `graph.nodes`, `graph.edges`, `findings`, and `warning` (ignoring any intentionally non-deterministic debug-only fields, of which there are none in the public type).

**Validates: Requirements 7.3**

### Property 8: RajahGraphData JSON round-trip

For any valid `RajahGraphData` value produced by `scan()`, serializing it with `JSON.stringify` and parsing the result with `JSON.parse` SHALL produce a value deeply equal to the original.

**Validates: Requirements 6.8**

### Property 9: Deleted-code yields no findings of either status

For any mission fixture pair (vulnerable, patched) where the learner instead deletes the vulnerable source/sink code entirely rather than guarding it, `scan()` on the resulting snippet SHALL return `findings: []` and a `graph` containing zero nodes with `status: 'cursed'` and zero nodes with `status: 'cleansed'`, so the mission verifier can distinguish "fixed" from "removed".

**Validates: Requirements 8.4**

## Error Handling

- **Empty input**: `scan('')` short-circuits before invoking the parser and returns `{ graph: { nodes: [], edges: [] }, findings: [], warning: null }` directly (Requirement 9.4). This is checked ahead of the parse step rather than relying on Babel to accept an empty program and the rule engine to find nothing, so the "no warning" guarantee does not depend on Babel's own treatment of empty source.
- **Parse failures**: `parse()` wraps `@babel/parser`'s call in try/catch. Any thrown `SyntaxError` is converted to a `ParseWarning { message, line, column }` using the error's `loc` property (Babel always supplies `loc` for syntax errors; if a future Babel version omits it, `line`/`column` fall back to `1`/`0` rather than being undefined, keeping the property's `line >= 1`/`column >= 0` invariant intact). `scan()` then returns `{ graph: { nodes: [], edges: [] }, findings: [], warning }`. The mission UI renders this as a non-blocking warning banner (Cinnabar Crimson `#C83E2B` text on `#181614` surface) instead of a crashed graph view, satisfying the Loading/Empty/Error state requirement from the design-system steering.
- **Correcting a syntax error**: because `scan()` is pure and stateless (no cache keyed on "last warning"), re-scanning corrected Source_Code on the next keystroke naturally returns `warning: null` with no special-case reset logic (Requirement 9.5).
- **Traversal failures**: `trace()` and each `detectX` rule are pure and operate only on the AST produced by a successful parse; they are not expected to throw. As a defense-in-depth measure, `scan()` wraps the trace + rule-engine + graph-build pipeline in a second try/catch; any unexpected internal error is surfaced as `warning: { message: 'Internal analysis error', line: 1, column: 0 }` with empty `graph`/`findings`, rather than propagating, so a bug in one rule can never crash the mission UI (Requirement 9.6).
- **Unsupported syntax**: code using syntax outside the configured Babel plugin set (`typescript`, `jsx`) surfaces as a normal parse error, not a special case.
- **Oversized input / performance budget**: the mission editor already bounds editable code size; the scanner does not impose an additional limit, but the `<=50ms` parse+traversal budget for inputs up to 500 lines (Requirement 1.3) is validated via a benchmark-style integration test (median of 20 runs) rather than a hard runtime assertion inside `scan()`, since failing the budget should not change `scan()`'s return value, only fail the benchmark test/CI gate.

## Testing Strategy

**Unit tests** (`tests/scanner/*.test.ts`, Vitest, matching existing `tests/**/*.test.ts` config):
- One fixture per curse type showing a minimal vulnerable example and its patched counterpart, asserting `scan()` returns the expected finding count and `cleansed` status respectively (directly covers Acceptance Criteria "vulnerable mission code returns >= 1 cursed path" / "patched code returns 0 cursed paths", Requirements 7.1, 7.2, 8.1).
- Edge cases: empty string input (`warning` null, empty graph, Requirement 9.4), whitespace-only input, comment-only input, literal-only `eval("1")` (must NOT flag Santet), guarded merge helper (must NOT flag Genderuwo).
- Syntax-error fixtures asserting `warning.message`, `warning.line` and `warning.column` are all populated and `graph`/`findings` are empty (Requirements 9.1-9.3); a follow-up assertion that re-scanning the corrected version of the same fixture returns `warning: null` (Requirement 9.5).
- Internal-error simulation (e.g. a rule module mocked to throw) asserting `scan()` still returns a `ParseWarning` instead of propagating the exception, and that the call site keeps running (Requirement 9.6).
- Deleted-code fixture per curse type: the vulnerable source/sink statements removed entirely rather than guarded, asserting `findings: []` and zero `cursed`/`cleansed` nodes (Requirement 8.4).
- `buildGraph()` unit test confirming an empty `DefUseGraph` (no sources/sinks) produces an empty but well-formed `RajahGraphData`.
- Benchmark/integration test measuring the median of 20 `scan()` runs over a generated ~500-line fixture and asserting the median duration is `<= 50ms` (Requirement 1.3); this is excluded from the property-test iteration budget since it is a single timing assertion, not a universal property.

**Property-based tests** (using `fast-check`, added as a dev dependency since it is not yet present in `package.json`; minimum 100 iterations per property, run via `vitest run`):
- A small source-snippet generator (`tests/scanner/generators.ts`) builds random variable names, random chains of re-assignment, and randomly selects which curse's source/sink wiring to inject, optionally wrapped in noise statements (unrelated `const`/`let` declarations) to ensure rules key on data flow and not statement position.
- Each property below is implemented as exactly one `fc.test`/`fc.assert` property test tagged with its design property number:
  - **Feature: ast-curse-scanner, Property 1: Tuyul detection on tainted DOM sinks**
  - **Feature: ast-curse-scanner, Property 2: Santet detection on dynamic code execution**
  - **Feature: ast-curse-scanner, Property 3: Banaspati detection on SQL string building**
  - **Feature: ast-curse-scanner, Property 4: Genderuwo detection gated by guard presence**
  - **Feature: ast-curse-scanner, Property 5: RajahGraphData structural invariant**
  - **Feature: ast-curse-scanner, Property 6: Parse error robustness**
  - **Feature: ast-curse-scanner, Property 7: Scan determinism (idempotence)**
  - **Feature: ast-curse-scanner, Property 8: RajahGraphData JSON round-trip**
  - **Feature: ast-curse-scanner, Property 9: Deleted-code yields no findings of either status**
- Property 6's generator additionally takes valid snippets from the other generators and applies random byte-offset truncation and random token substitution/deletion to produce likely-invalid inputs, plus a dedicated generator for arbitrary printable-ASCII strings to cover inputs with no relation to valid syntax at all.
- Property 7 reuses every generator from Properties 1-6 (valid and invalid snippets alike): for each generated string, call `scan()` twice and deep-equal the two results, confirming no hidden non-determinism (random ids, Map iteration order, etc.) leaks into the public output.
- Property 8 reuses the valid-snippet generators from Properties 1-5 (which exercise `buildGraph()` with non-trivial node/edge sets) plus the empty-graph case, running each resulting `graph` through `JSON.parse(JSON.stringify(graph))` and deep-equaling against the original.
- Property 9 extends the Property 1-4 generators with a "deletion" transform that strips the generated source and sink statements (rather than injecting a guard), asserting the resulting snippet produces no findings and no cursed/cleansed nodes.

**Dual-gate anti-cheat tests** (integration, per mission fixture, satisfying the security-pedagogy steering's Dual-Gate Verification rule):
- **Gate 1 (Functional Check)**: the patched/cleansed version of each mission fixture still parses and still exposes the same intended feature behavior (e.g., the merge helper still merges plain keys correctly) - prevents a learner from passing by deleting functionality instead of guarding it.
- **Gate 2 (Exploit Check)**: the patched fixture, when scanned, returns 0 cursed findings for its curse type AND a secondary Babel-AST assertion confirms the specific guard construct (e.g., a `hasOwnProperty`/`Object.hasOwn`/key-blocklist check) is actually present in the function body, not merely that the finding disappeared incidentally (e.g. via dead code).
- These run as ordinary Vitest integration tests (1-3 fixtures per curse), not property tests, per the PBT decision guide: mission fixture content is curated, not generated.
