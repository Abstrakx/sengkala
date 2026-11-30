# Implementation Plan: Dual-Gate Ruwatan Harness

## Overview

Implementation is in TypeScript under `src/lib/ruwatan/`, following the design. Build order: shared types, diff engine, sandbox runner, Gate 1, AST sink check, Gate 2, receipt builder, the `runRuwatan()` orchestrator, curated fixtures, then the mission UI panel. All learner code runs only inside the sandboxed iframe (`sandbox="allow-scripts"`, no `allow-same-origin`, 1500 ms timeout). Nothing executes on the server.

**Dependency on `ast-curse-scanner`:** the AST sink check and Static Ritual mode call the pure `scan()` function and use the `ScanResult`, `CurseFinding`, and `ParseWarning` types from `src/lib/scanner` (see `.kiro/specs/ast-curse-scanner/design.md`). That spec must expose these before tasks 6 and later can compile. Until then, code against the types and inject `scan` as a parameter (as the design's `checkAstSink` and `evaluateGate2` signatures already do). Tests use mocked `scan()` results.

## Tasks

- [ ] 1. Set up module structure, types, and test tooling
  - [ ] 1.1 Create `src/lib/ruwatan/types.ts`
    - Define `GateNumber`, `CaseOutcome`, `GateResult`, `DiffLine`, `VerificationReceipt`, `BenignCase`, `ExploitPayload`, `MissionFixture`, `RunRuwatanResult` and the `runRuwatan` signature from the design
    - Import `ScanResult`, `CurseFinding`, `ParseWarning` from `src/lib/scanner` (ast-curse-scanner dependency)
    - _Requirements: 3.1, 6.2, 10.2_

  - [ ] 1.2 Add `fast-check` as a dev dependency and prepare the test environment
    - Add `fast-check` to `package.json` devDependencies if absent (the ast-curse-scanner spec adds the same dependency, so avoid duplicates)
    - Configure `vitest.config.ts` so `tests/ruwatan/**/*.test.ts(x)` can use a DOM environment (jsdom) for iframe and component tests
    - Create `tests/ruwatan/generators.ts` with generators for `MissionFixture`-shaped objects, mocked sandbox response sequences (success, timeout, thrown error, varying delay), `ScanResult`-shaped values compatible with the scanner types, and multi-line source string pairs
    - _Requirements: 1.1, 2.1_

- [ ] 2. Implement the Diff Engine
  - [ ] 2.1 Implement `src/lib/ruwatan/diff.ts`
    - `buildDiff(original, patched): DiffLine[]` using a line-based LCS diff with markers `added`, `removed`, `unchanged`
    - `applyDiff(original, diff): string` (used by tests only)
    - _Requirements: 6.1, 6.3, 6.8_

  - [ ]* 2.2 Write property test for diff/patch round-trip
    - **Property 19: Diff/patch round-trip**
    - **Validates: Requirements 6.7**

  - [ ]* 2.3 Write property test for identical-source diff
    - **Property 20: Identical source yields an all-unchanged diff**
    - **Validates: Requirements 6.8**

  - [ ]* 2.4 Write unit tests for `buildDiff`
    - Assert exact `DiffLine[]` output for small known source pairs
    - _Requirements: 6.1, 6.3_

- [ ] 3. Implement the Sandbox Runner
  - [ ] 3.1 Implement `src/lib/ruwatan/sandbox.ts`
    - Create a fresh iframe per run with `sandbox="allow-scripts"` and no `allow-same-origin`, with a per-run token from `crypto.getRandomValues`
    - Single `message` listener that discards messages whose `event.source !== frame.contentWindow` or whose `runToken` differs from the current token
    - `runInSandbox(instruction)` using `postMessage` only, with a 1500 ms `setTimeout` per case, cleared on response; late responses after timeout are ignored
    - Remove the frame, detach the listener, and clear pending timers on teardown, including on error
    - Wrap frame creation in try/catch and surface a distinct creation-failure error for the UI retry state
    - The sandboxed script wraps case logic in try/catch and posts `{ error }`
    - Do not use `eval`, `new Function`, or `vm` in the harness module itself
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 2.1, 2.2, 2.3, 5.8, 8.2, 8.3, 8.4, 9.5_

  - [ ]* 3.2 Write property test for foreign-source messages
    - **Property 1: Foreign-source messages are discarded**
    - **Validates: Requirements 1.4**

  - [ ]* 3.3 Write property test for run-token filtering
    - **Property 22: Only the message carrying the current run token can determine a gate outcome**
    - **Validates: Requirements 8.2, 8.3**

  - [ ]* 3.4 Write property test for frame removal
    - **Property 2: Sandbox_Frame is always removed after a run**
    - **Validates: Requirements 1.5**

  - [ ]* 3.5 Write property test for fresh frame and token per run
    - **Property 3: Each run gets a fresh, distinct Sandbox_Frame and run token**
    - **Validates: Requirements 1.7**

  - [ ]* 3.6 Write property test for timeout failure
    - **Property 4: Timeout failure is reported on the gate awaiting a response**
    - Use fake timers
    - **Validates: Requirements 2.2**

  - [ ]* 3.7 Write property test for on-time response
    - **Property 5: An on-time response cancels the timeout**
    - **Validates: Requirements 2.3**

  - [ ]* 3.8 Write unit tests for sandbox attributes and messaging
    - Assert `sandbox="allow-scripts"` with no `allow-same-origin`, `postMessage`-only communication, no `fetch`/`XMLHttpRequest` with learner code, and a 1500 ms timer on case start
    - Assert a source-level check that the harness modules contain no `eval`, `new Function`, or `vm` usage
    - _Requirements: 1.1, 1.2, 1.3, 1.6, 2.1, 5.8_

- [ ] 4. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 5. Implement Gate 1 (Functional Check)
  - [ ] 5.1 Implement `src/lib/ruwatan/gate1.ts`
    - `evaluateGate1(fixture, learnerCode, runInSandbox): Promise<GateResult>`
    - Detect empty, whitespace-only, or comment-only code and fail with `no-functional-code` before touching the sandbox
    - Run every `BenignCase` once, compare actual to expected with structural equality, report the failing case, the error message on thrown errors, and `timeout` on timeouts
    - _Requirements: 3.2, 3.3, 3.4, 3.5, 3.6, 2.2_

  - [ ]* 5.2 Write property test for exactly-once Benign_Case execution
    - **Property 7: Every Benign_Case is executed exactly once**
    - **Validates: Requirements 3.2**

  - [ ]* 5.3 Write property test for per-case matching
    - **Property 8: Gate 1 outcome reflects per-case matching**
    - **Validates: Requirements 3.3, 3.4**

  - [ ]* 5.4 Write property test for functionally-empty code
    - **Property 9: Functionally-empty Learner_Code always fails Gate 1 with a fixed reason**
    - **Validates: Requirements 3.5**

  - [ ]* 5.5 Write property test for uncaught errors
    - **Property 10: An uncaught error during a Benign_Case fails Gate 1 with that error's message**
    - **Validates: Requirements 3.6**

  - [ ]* 5.6 Write unit tests for Gate 1
    - Cover all-pass, single mismatch, comment-only code, and a throwing case
    - _Requirements: 3.3, 3.4, 3.5, 3.6_

- [ ] 6. Implement the AST Sink Check
  - [ ] 6.1 Implement `src/lib/ruwatan/astSinkCheck.ts`
    - `checkAstSink(fixture, learnerCode, scan)` calls the `ast-curse-scanner` `scan()` exactly once
    - Fail on a non-null `warning` (report message, line, column), on a finding whose `curse` equals the fixture curse (report CWE and path line numbers), or on a missing `requiredGuard`
    - Implement guard detection as an AST pattern matcher (`Object.hasOwn`, `hasOwnProperty`, key blocklist, `.text()`, `JSON.parse`), not a source-text regex
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.8_

  - [ ]* 6.2 Write property test for AST sink check outcome
    - **Property 14: AST sink check outcome is determined by warning presence, matching findings, and guard presence**
    - Use mocked `scan()` results
    - **Validates: Requirements 5.2, 5.3, 5.4, 5.5**

  - [ ]* 6.3 Write unit tests for guard detection
    - Present and absent guard pairs for each guard construct, and `scan()` mocked with a warning and with a matching finding
    - _Requirements: 5.2, 5.3, 5.5_

- [ ] 7. Implement Gate 2 (Exploit Check)
  - [ ] 7.1 Implement `src/lib/ruwatan/gate2.ts`
    - `evaluateGate2(fixture, learnerCode, runInSandbox, scan): Promise<GateResult>`
    - Select payloads matching the mission CWE, run all of them before recording the runtime outcome, report the first payload whose marker was observed
    - Combine with `checkAstSink` as a logical AND
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 5.6, 5.7_

  - [ ]* 7.2 Write property test for exactly-once payload execution
    - **Property 12: Every Exploit_Payload is executed exactly once, and the runtime outcome is recorded only after all complete**
    - **Validates: Requirements 4.1, 4.4, 4.5**

  - [ ]* 7.3 Write property test for marker observation
    - **Property 13: Gate 2 runtime outcome reflects exploit marker observation**
    - **Validates: Requirements 4.2, 4.3**

  - [ ]* 7.4 Write property test for the Gate 2 AND rule
    - **Property 15: Gate 2 passes if and only if both sub-checks pass**
    - **Validates: Requirements 5.6, 5.7**

- [ ] 8. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 9. Implement the Receipt Builder
  - [ ] 9.1 Implement `src/lib/ruwatan/receipt.ts`
    - `buildReceipt(fixture, learnerCode, gate1, gate2)` with a SHA-256 hash from `crypto.subtle.digest`, an ISO 8601 timestamp, mission id, CWE, and both gate results
    - Throw a descriptive error when `crypto.subtle` is unavailable
    - _Requirements: 6.2, 6.5_

  - [ ]* 9.2 Write property test for receipt JSON round-trip
    - **Property 18: Verification_Receipt JSON round-trip**
    - **Validates: Requirements 6.6**

  - [ ]* 9.3 Write unit tests for receipt fields
    - Assert field values, ISO 8601 format, and the missing-`crypto.subtle` error
    - _Requirements: 6.2, 6.5_

- [ ] 10. Implement the `runRuwatan()` orchestrator
  - [ ] 10.1 Implement `src/lib/ruwatan/index.ts`
    - Route non-JavaScript/jQuery fixtures to Static Ritual mode: call only `scan()`, create no frame, and set `mode: 'static'` on both results
    - Otherwise create a fresh sandbox session, run Gate 1, then Gate 2 only if Gate 1 passed (Gate 2 result `evaluated: false` otherwise), and always tear down the session
    - Build `diff` and `receipt` only when both gates pass, otherwise return `null` for both
    - Export `runRuwatan` as the public entry point
    - _Requirements: 1.5, 1.7, 3.1, 3.7, 6.1, 6.2, 6.4, 10.1, 10.2_

  - [ ]* 10.2 Write property test for Gate 1 before Gate 2 ordering
    - **Property 6: Gate 1 always runs to completion before Gate 2 begins**
    - **Validates: Requirements 3.1**

  - [ ]* 10.3 Write property test for Gate 1 failure skipping Gate 2
    - **Property 11: Gate 1 failure always skips Gate 2**
    - **Validates: Requirements 3.7**

  - [ ]* 10.4 Write property test for Diff_View production
    - **Property 16: Diff_View is produced with a valid marker on every line, only once both gates pass**
    - **Validates: Requirements 6.1, 6.3**

  - [ ]* 10.5 Write property test for receipt gating
    - **Property 17: Verification_Receipt is generated if and only if both gates passed, with correct fields**
    - **Validates: Requirements 6.2, 6.4**

  - [ ]* 10.6 Write property test for determinism
    - **Property 21: Verification is deterministic across repeated runs**
    - Use deterministic mocked sandbox responses
    - **Validates: Requirements 8.1**

  - [ ]* 10.7 Write property test for Static Ritual mode
    - **Property 23: Static Ritual mode never executes code and always labels results static**
    - **Validates: Requirements 10.1, 10.2**

- [ ] 11. Add curated Mission_Fixtures and integration tests
  - [ ] 11.1 Create `src/lib/ruwatan/fixtures/` with 1 to 3 fixtures per curse
    - Each fixture has `originalSource`, `benignCases`, `exploitPayloads` with markers, `requiredGuard` where applicable, and a `referencePatch`
    - Cover `tuyul`, `santet`, `banaspati`, and `genderuwo`
    - _Requirements: 4.4, 5.5, 7.1, 7.2, 7.3_

  - [ ]* 11.2 Write integration tests for the reference patch and vulnerable baseline
    - Reference patch passes both gates with a median under 200 ms over 20 runs
    - Unmodified vulnerable source passes Gate 1 and fails Gate 2
    - Parent/top/document access from inside the frame is blocked and does not alter the gate outcome (run in a real or headless browser environment)
    - _Requirements: 7.1, 7.2, 7.3, 8.4_

- [ ] 12. Build the Ruwatan UI panel
  - [ ] 12.1 Implement the `[ PERFORM RUWATAN ]` panel component
    - Loading state, disabled control while running, gate failure reasons in `#C83E2B`, Diff_View and receipt in `#3B8C6E`, frame-creation error state with a retry control, `outline: 2px solid #C99A49` focus ring, and a `static` label in Static Ritual mode
    - Follow the Sengkala design system: 0px radius, no em dashes in copy
    - Wire the component to `runRuwatan()` in the mission page
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 10.2_

  - [ ]* 12.2 Write component tests for UI states
    - Cover loading, disabled, failure color, success styling, error with retry, and focus ring styles
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7_

- [ ] 13. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each task references specific requirements for traceability
- Property tests use `fast-check` with at least 100 iterations and are tagged `Feature: ruwatan-harness, Property N: ...`
- The `ast-curse-scanner` `scan()` API and types are a prerequisite for tasks 6, 7, 10, and 11
- Learner code is never executed on the server or outside the sandboxed iframe

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["2.1", "3.1", "6.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "2.4", "3.2", "3.3", "3.4", "3.5", "3.6", "3.7", "3.8", "5.1", "6.2", "6.3", "9.1"] },
    { "id": 3, "tasks": ["4"] },
    { "id": 4, "tasks": ["5.2", "5.3", "5.4", "5.5", "5.6", "7.1", "9.2", "9.3"] },
    { "id": 5, "tasks": ["7.2", "7.3", "7.4", "8"] },
    { "id": 6, "tasks": ["10.1", "11.1"] },
    { "id": 7, "tasks": ["10.2", "10.3", "10.4", "10.5", "10.6", "10.7", "11.2", "12.1"] },
    { "id": 8, "tasks": ["12.2"] },
    { "id": 9, "tasks": ["13"] }
  ]
}
```
