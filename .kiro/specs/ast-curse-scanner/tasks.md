# Implementation Plan: AST Curse Scanner & Rajah Taint Graph

## Overview

Implement the client-side scanner in TypeScript under `src/lib/scanner/`, following the design's pipeline: parser, taint tracer, four curse rules, graph builder, and the public `scan()` entry point. The scanner never executes submitted code. Tests live in `tests/scanner/` and use Vitest with `fast-check` for the design's correctness properties.

## Tasks

- [ ] 1. Set up dependencies, shared types and test generators
  - [ ] 1.1 Add dependencies and define shared types
    - Add `@babel/parser`, `@babel/traverse` and `@types/babel__traverse` to `package.json`, and `fast-check` as a dev dependency (run `npm install`)
    - Create `src/lib/scanner/types.ts` with `CurseKind`, `NodeKind`, `NodeStatus`, `RajahNode`, `RajahEdge`, `RajahGraphData`, `CurseFinding`, `ParseWarning`, `ScanResult` and the `scan` signature
    - Add internal `DefUseNode`, `DefUseEdge` and `DefUseGraph` types in `src/lib/scanner/internal.ts` (not exported from the public API)
    - The sink node must be able to carry the spirit name and CWE identifier (add optional `cwe` to `RajahNode`)
    - _Requirements: 6.1, 6.2, 6.7, 9.2_

  - [ ]* 1.2 Create fast-check snippet generators
    - Create `tests/scanner/generators.ts` with generators for variable names, re-assignment chains, noise statements, and per-curse vulnerable, patched and "deleted" snippets
    - Add generators that corrupt valid snippets (truncation, token deletion or substitution) and an arbitrary printable-ASCII string generator
    - _Requirements: 2.1, 3.1, 4.1, 5.1, 8.4, 9.1_

- [ ] 2. Implement the parser layer
  - [ ] 2.1 Implement `parse()` in `src/lib/scanner/parse.ts`
    - Wrap `@babel/parser` with the `typescript` and `jsx` plugins inside try/catch
    - Return the AST or a `ParseWarning { message, line, column }` from Babel's error `loc`, falling back to line 1, column 0
    - Never throw and never execute the source
    - _Requirements: 1.1, 1.2, 1.5, 9.1, 9.2_

  - [ ]* 2.2 Write unit tests for the parser
    - Syntax-error fixtures assert `message`, `line >= 1` and `column >= 0` are populated
    - JS, JSX and TypeScript snippets all parse
    - _Requirements: 1.2, 9.1, 9.2_

- [ ] 3. Implement the taint tracer
  - [ ] 3.1 Implement `trace()` in `src/lib/scanner/trace.ts`
    - Use a single `@babel/traverse` pass to build the `DefUseGraph`: variable declarations and assignments become nodes, references and call arguments create edges to their declaration site
    - Record `sinkCalls` for html, eval, sql and merge-assign sinks and mark literal nodes with `isLiteral`
    - Use deterministic ids (counter plus AST path), with no randomness or timestamps
    - Keep 1-indexed `lineNumber` from `node.loc.start.line`
    - _Requirements: 1.4, 2.4, 6.3, 7.3_

- [ ] 4. Implement the curse rule engine
  - [ ] 4.1 Implement `detectTuyul` in `src/lib/scanner/rules/tuyul.ts`
    - Sources: `location.*`, `document.URL`, untrusted params
    - Sinks: `.html()`, `innerHTML =`, `document.write()`, with CWE-79
    - Include intermediate assignments as transform nodes in `pathNodeIds`
    - Report `.text()` and `textContent` paths as cleansed
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_

  - [ ] 4.2 Implement `detectSantet` in `src/lib/scanner/rules/santet.ts`
    - Flag non-literal values reaching `eval()` or `new Function()` with CWE-95
    - Do not flag string literals without interpolation
    - Treat `JSON.parse()` replacement as cleansed or no finding
    - _Requirements: 3.1, 3.2, 3.3, 3.4_

  - [ ] 4.3 Implement `detectBanaspati` in `src/lib/scanner/rules/banaspati.ts`
    - Match template literals with interpolation and `+` concatenation with a non-literal operand containing `SELECT`, `INSERT`, `UPDATE` or `DELETE` (case-insensitive) passed as a query, with CWE-89
    - Treat placeholder queries with a separate parameters argument as cleansed
    - _Requirements: 4.1, 4.2, 4.3, 4.4_

  - [ ] 4.4 Implement `detectGenderuwo` in `src/lib/scanner/rules/genderuwo.ts`
    - Detect recursive merge functions that assign `target[key]` by dynamic key from a parameter object, with CWE-1321
    - Treat key checks for `__proto__`, `constructor`, `prototype` (via `if`, `continue`, early `return`) and `Object.hasOwn` with an allowlist as cleansed
    - _Requirements: 5.1, 5.2, 5.3, 5.4_

- [ ] 5. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 6. Implement the graph builder
  - [ ] 6.1 Implement `buildGraph()` in `src/lib/scanner/buildGraph.ts`
    - Merge the def-use graph and findings into `RajahGraphData` with unique node and edge ids
    - Mark nodes and edges on cursed paths `cursed` and on protected paths `cleansed`
    - Emit only nodes and edges on finding paths, so code with no sources and sinks, and deleted code, yield empty arrays
    - Attach spirit name and CWE to sink nodes, and guarantee at least one source and one sink per finding
    - Output must be `@xyflow/react` compatible apart from layout positions
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 8.2, 8.3, 8.4_

  - [ ]* 6.2 Write unit tests for `buildGraph()`
    - An empty `DefUseGraph` produces an empty, well-formed `RajahGraphData`
    - Cursed and cleansed status assignment on a hand-built path
    - _Requirements: 6.1, 8.2, 8.3_

- [ ] 7. Implement and wire the public `scan()` entry point
  - [ ] 7.1 Implement `scan()` in `src/lib/scanner/scan.ts` and `src/lib/scanner/index.ts`
    - Short-circuit empty string to `{ graph: { nodes: [], edges: [] }, findings: [], warning: null }`
    - Call `parse`, return empty graph and findings plus the warning on syntax error
    - Otherwise run `trace`, the four rules and `buildGraph` inside a second try/catch that returns `warning: { message: 'Internal analysis error', line: 1, column: 0 }` with an empty graph
    - Keep `scan()` pure and stateless so correcting a syntax error clears the warning on the next call
    - _Requirements: 1.1, 1.5, 7.1, 7.2, 7.3, 8.1, 9.1, 9.3, 9.4, 9.5, 9.6_

- [ ] 8. Write scanner tests
  - [ ]* 8.1 Write property test for Tuyul detection
    - **Property 1: Tuyul detection on tainted DOM sinks**
    - **Validates: Requirements 2.1, 2.2, 2.3, 2.4**

  - [ ]* 8.2 Write property test for Santet detection
    - **Property 2: Santet detection on dynamic code execution**
    - **Validates: Requirements 3.1, 3.2, 3.3**

  - [ ]* 8.3 Write property test for Banaspati detection
    - **Property 3: Banaspati detection on SQL string building**
    - **Validates: Requirements 4.1, 4.2, 4.3**

  - [ ]* 8.4 Write property test for Genderuwo detection
    - **Property 4: Genderuwo detection gated by guard presence**
    - **Validates: Requirements 5.1, 5.2, 5.3**

  - [ ]* 8.5 Write property test for graph structural invariant
    - **Property 5: RajahGraphData structural invariant**
    - **Validates: Requirements 6.2, 6.3, 6.4**

  - [ ]* 8.6 Write property test for parse error robustness
    - **Property 6: Parse error robustness**
    - **Validates: Requirements 9.1, 9.2, 9.3, 9.6**

  - [ ]* 8.7 Write property test for scan determinism
    - **Property 7: Scan determinism (idempotence)**
    - **Validates: Requirements 7.3**

  - [ ]* 8.8 Write property test for JSON round-trip
    - **Property 8: RajahGraphData JSON round-trip**
    - **Validates: Requirements 6.8**

  - [ ]* 8.9 Write property test for deleted-code behavior
    - **Property 9: Deleted-code yields no findings of either status**
    - **Validates: Requirements 8.4**

  - [ ]* 8.10 Write unit tests for fixtures and edge cases
    - Vulnerable fixture returns at least one cursed finding with exact source and sink line numbers, and patched fixture returns zero cursed paths, for each curse
    - Empty, whitespace-only and comment-only input return an empty graph with `warning: null`
    - Literal-only `eval("1")` is not flagged, and a guarded merge helper is not flagged
    - Re-scanning corrected code after a syntax error returns `warning: null`
    - _Requirements: 3.3, 5.2, 7.1, 7.2, 8.1, 8.3, 9.4, 9.5_

  - [ ]* 8.11 Write unit test for internal-error handling
    - Mock a rule module to throw and assert `scan()` returns the `Internal analysis error` warning with an empty graph and does not throw
    - _Requirements: 9.6_

  - [ ]* 8.12 Write benchmark test for the performance budget
    - Generate a ~500-line fixture and assert the median of 20 `scan()` runs is at most 50 ms
    - _Requirements: 1.3_

  - [ ]* 8.13 Write dual-gate integration tests for mission fixtures
    - Gate 1: the patched fixture still parses and keeps its functional behavior
    - Gate 2: the patched fixture has zero cursed findings and a Babel AST assertion confirms the guard construct is present
    - Cover 1 to 3 fixtures per curse
    - _Requirements: 8.1, 8.2_

- [ ] 9. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design
- Unit tests validate specific examples and edge cases
- The scanner must never use `eval`, `vm`, `child_process` or dynamic `Function` construction

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "2.1", "3.1"] },
    { "id": 2, "tasks": ["2.2", "4.1", "4.2", "4.3", "4.4", "6.1"] },
    { "id": 3, "tasks": ["5"] },
    { "id": 4, "tasks": ["6.2", "7.1"] },
    { "id": 5, "tasks": ["8.1", "8.2", "8.3", "8.4", "8.5", "8.6", "8.7", "8.8", "8.9", "8.10", "8.11", "8.12", "8.13"] },
    { "id": 6, "tasks": ["9"] }
  ]
}
```
