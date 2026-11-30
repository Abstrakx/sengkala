# Design Document: Dual-Gate Ruwatan Harness

## Overview

The Dual-Gate Ruwatan Harness is the client-side verification engine that runs when a learner activates `[ PERFORM RUWATAN ]` on a Sengkala mission. It runs the Learner_Code in an isolated, disposable `iframe` (the Sandbox_Frame), evaluates Gate 1 (Functional Check) and, only if Gate 1 passes, Gate 2 (Exploit Check: a runtime payload sweep plus a static AST sink check reusing `scan()` from the `ast-curse-scanner` spec). When both gates pass it produces a line-by-line Diff_View and a JSON-serializable Verification_Receipt. For non-JavaScript/jQuery missions it runs a Static Ritual mode that never executes code.

This design implements the **Zero Server RCE Rule**: Learner_Code is never sent to a server and never executed outside the sandboxed `iframe` (`sandbox="allow-scripts"`, no `allow-same-origin`). It implements the **Dual-Gate Verification (Anti-Cheat)** rule directly: Gate 1 is the functional check that stops deletion-based cheating, Gate 2 is the exploit check that stops cosmetic patches.

## Architecture

```mermaid
flowchart TD
    A[Learner activates PERFORM RUWATAN] --> B{Mission language is JS/jQuery?}
    B -->|No| S[Static Ritual mode: scan via AST_Scanner only, no execution]
    S --> SR[Both Gate_Results labeled 'static']
    B -->|Yes| C[Create new Sandbox_Frame + run token]
    C --> D[Gate 1: run every Benign_Case in Sandbox_Frame]
    D --> E{Gate 1 passed?}
    E -->|No| F[Gate_Result 1 = failed; Gate_Result 2 = not-evaluated]
    E -->|Yes| G[Gate 2a: run every Exploit_Payload in Sandbox_Frame]
    G --> H[Gate 2b: call AST_Scanner.scan on Learner_Code]
    H --> I{Runtime outcome AND AST sink check both passed?}
    I -->|No| J[Gate_Result 2 = failed]
    I -->|Yes| K[Gate_Result 2 = passed]
    K --> L[Generate Diff_View + Verification_Receipt]
    J --> M[No Verification_Receipt]
    F --> M
```

```mermaid
sequenceDiagram
    participant UI as Mission UI
    participant H as Ruwatan_Harness
    participant F as Sandbox_Frame (iframe)
    UI->>H: activate PERFORM RUWATAN
    H->>H: generate runToken, create Sandbox_Frame
    H->>F: postMessage({ runToken, case }) per Benign_Case
    F->>H: postMessage({ runToken, result }) or (timeout)
    H->>H: start 1500ms Execution_Timeout per case
    Note over H,F: discard any message whose source !== frame.contentWindow<br/>or whose runToken !== current runToken
    H->>H: evaluate Gate 1
    alt Gate 1 failed
        H->>UI: Gate_Result(1, failed), Gate_Result(2, not-evaluated)
    else Gate 1 passed
        H->>F: postMessage({ runToken, payload }) per Exploit_Payload
        F->>H: postMessage({ runToken, markerObserved })
        H->>H: scan(learnerCode) [pure, no frame involved]
        H->>H: evaluate Gate 2 = runtimeOutcome AND astSinkCheck
        H->>F: remove Sandbox_Frame from document
        H->>UI: Gate_Result(1, passed), Gate_Result(2, ...)
    end
```

## Components and Interfaces

```typescript
// src/lib/ruwatan/types.ts

export type GateNumber = 1 | 2;

export interface CaseOutcome {
  caseId: string;
  passed: boolean;
  actual?: unknown;
  expected?: unknown;
  errorMessage?: string;
  markerObserved?: boolean; // Exploit_Payload cases only
}

export interface GateResult {
  gate: GateNumber;
  passed: boolean;
  reason: string;              // e.g. "timeout", "no-functional-code", "exploit-payload-succeeded", "ast-sink-finding", "ok"
  cases: CaseOutcome[];
  evaluated: boolean;          // false only for Gate 2 when Gate 1 failed (Requirement 3.7)
  mode: 'dynamic' | 'static';  // Requirement 10.2
  astWarning?: { message: string; line: number; column: number } | null;
}

export interface DiffLine {
  line: string;
  marker: 'added' | 'removed' | 'unchanged';
}

export interface VerificationReceipt {
  missionId: string;
  cwe: string;
  gate1: GateResult;
  gate2: GateResult;
  timestamp: string;     // ISO 8601
  learnerCodeHash: string;
}

export interface BenignCase {
  id: string;
  run: (learnerCode: string) => unknown; // serialized into a postMessage instruction, see Data Models
  expected: unknown;
}

export interface ExploitPayload {
  id: string;
  cwe: string;
  marker: string;        // unique token the harness looks for in frame output to detect exploit success
  run: (learnerCode: string) => unknown;
}

export interface MissionFixture {
  missionId: string;
  cwe: string;
  curse: 'tuyul' | 'santet' | 'banaspati' | 'genderuwo';
  language: 'javascript' | 'jquery' | string; // non-JS/jQuery values route to Static Ritual mode
  originalSource: string;
  requiredGuard?: string;      // e.g. 'Object.hasOwn' | 'hasOwnProperty' | '.text()' | 'JSON.parse'
  benignCases: BenignCase[];
  exploitPayloads: ExploitPayload[];
  referencePatch: string;
}

export interface RunRuwatanResult {
  gate1: GateResult;
  gate2: GateResult;
  diff: DiffLine[] | null;            // null unless both gates passed
  receipt: VerificationReceipt | null; // null unless both gates passed
}

export function runRuwatan(fixture: MissionFixture, learnerCode: string): Promise<RunRuwatanResult>;
```

- `runRuwatan()` is the single public entry point used by the mission UI (Requirement 3.1 ordering, 6.1/6.2/6.4 receipt gating). It orchestrates: mode selection (Requirement 10.1), Sandbox_Frame lifecycle (Requirement 1.5, 1.7), Gate 1, Gate 2, and Diff_View/Verification_Receipt generation.
- **Sandbox Runner** (`src/lib/ruwatan/sandbox.ts`): owns Sandbox_Frame creation/removal, run-token generation, the `postMessage` protocol, the message listener (source + token filtering, Requirements 1.3, 1.4, 8.2, 8.3), and the 1500 ms Execution_Timeout per case (Requirements 2.1-2.3). Exposes `runInSandbox(instruction): Promise<{ result?: unknown; markerObserved?: boolean; timedOut: boolean }>` used by both gates; never calls `eval`/`new Function`/`vm` itself (Requirement 5.8) — it only ever constructs the iframe's `srcdoc` document once per frame and communicates via `postMessage`.
- **Gate 1 Evaluator** (`src/lib/ruwatan/gate1.ts`): pure orchestration function `evaluateGate1(fixture, learnerCode, runInSandbox): Promise<GateResult>`. Detects functionally-empty Learner_Code (Requirement 3.5) before touching the sandbox; otherwise runs every `BenignCase` via `runInSandbox` and compares `actual` to `expected` with structural equality.
- **Gate 2 Evaluator** (`src/lib/ruwatan/gate2.ts`): pure orchestration function `evaluateGate2(fixture, learnerCode, runInSandbox, scan): Promise<GateResult>`. Runs the runtime payload sweep (Requirement 4.1-4.5) and the AST sink check (Requirement 5.1-5.5) and ANDs the two outcomes (Requirement 5.6/5.7).
- **AST Sink Check** (`src/lib/ruwatan/astSinkCheck.ts`): `checkAstSink(fixture, learnerCode, scan): { passed: boolean; reason: string; astWarning: ParseWarning | null }`. Calls `scan(learnerCode)` from `src/lib/scanner` (the `ast-curse-scanner` public API) exactly once. Fails when `warning !== null`, or when `findings` contains an entry with `curse === fixture.curse`, or when `fixture.requiredGuard` is set and not structurally present (reusing the same Babel AST philosophy as the scanner: a lightweight guard-pattern matcher over the AST, not a regex over source text, so renamed-but-equivalent guards are still recognized and cosmetic whitespace/comment changes cannot fool it).
- **Diff Engine** (`src/lib/ruwatan/diff.ts`): `buildDiff(original: string, patched: string): DiffLine[]`, a line-based LCS diff (Requirement 6.1, 6.3, 6.8) and its inverse `applyDiff(original: string, diff: DiffLine[]): string` used only by the round-trip property test (Requirement 6.7), not by production code.
- **Receipt Builder** (`src/lib/ruwatan/receipt.ts`): `buildReceipt(fixture, learnerCode, gate1, gate2): VerificationReceipt`, called by `runRuwatan()` only when both `gate1.passed && gate2.passed` (Requirement 6.2, 6.4). Hashes `learnerCode` with `crypto.subtle.digest('SHA-256', ...)` (browser-native, no new dependency) and formats `timestamp` with `new Date().toISOString()`.
- **UI layer** (mission page, out of scope for this spec beyond consuming `RunRuwatanResult`): renders loading/disabled/error/pass/fail states per Requirement 9.1-9.7.

All modules above run exclusively in the learner's browser. `checkAstSink` calls the already-pure, already-client-side `scan()` function; it never introduces server execution, satisfying the Zero Server RCE Rule end to end.

### Message Protocol (Sandbox Runner)

| Direction | Shape | Notes |
|---|---|---|
| Harness -> Frame | `{ runToken: string, kind: 'benign' \| 'exploit', caseId: string, instruction: string }` | `instruction` is a small serialized script built from the fixture's case definition and the current Learner_Code; constructed by the harness, never containing server data. |
| Frame -> Harness | `{ runToken: string, caseId: string, result?: unknown, markerObserved?: boolean, error?: string }` | Harness ignores any message where `event.source !== sandboxFrame.contentWindow` (Requirement 1.4) or `message.runToken !== currentRunToken` (Requirement 8.2, 8.3). |

## Data Models

```typescript
// Internal, not exported from the public API surface

interface PendingCaseRun {
  runToken: string;
  caseId: string;
  timeoutHandle: ReturnType<typeof setTimeout>;
  resolve: (outcome: { result?: unknown; markerObserved?: boolean; timedOut: boolean; errorMessage?: string }) => void;
}

interface SandboxSession {
  runToken: string;
  frame: HTMLIFrameElement;
  pending: Map<string, PendingCaseRun>; // keyed by caseId
}
```

`SandboxSession` is created fresh per `runRuwatan()` call (Requirement 1.7) and torn down (frame removed, listener detached, all pending timeouts cleared) once Gate 1 and Gate 2 (or the Gate-1-failure short-circuit) have settled (Requirement 1.5).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Foreign-source messages are discarded

For any sequence of incoming messages where at least one message's `source` is not the current Sandbox_Frame's `contentWindow`, the Ruwatan_Harness SHALL NOT change any gate's `CaseOutcome` or `GateResult` state as a result of that message, regardless of the message's payload shape.

**Validates: Requirements 1.4**

### Property 2: Sandbox_Frame is always removed after a run

For any run outcome (a case result arrives, a case times out, or the Sandbox_Frame throws), once the Ruwatan_Harness has finished evaluating the gates for that run, the Sandbox_Frame element SHALL no longer be present in the document.

**Validates: Requirements 1.5**

### Property 3: Each run gets a fresh, distinct Sandbox_Frame and run token

For any sequence of 2 or more consecutive `runRuwatan()` invocations, no two invocations in the sequence SHALL share the same Sandbox_Frame element reference or the same run token.

**Validates: Requirements 1.7**

### Property 4: Timeout failure is reported on the gate awaiting a response

For any case (Benign_Case or Exploit_Payload) whose Sandbox_Frame response never arrives, once 1500 ms have elapsed the Ruwatan_Harness SHALL remove the Sandbox_Frame and mark the gate that was awaiting that case as failed with `reason: 'timeout'`.

**Validates: Requirements 2.2**

### Property 5: An on-time response cancels the timeout

For any case whose Sandbox_Frame response arrives at any delay strictly less than 1500 ms, the Ruwatan_Harness SHALL NOT report a `timeout` failure for that case, and the gate outcome SHALL instead reflect the delivered response.

**Validates: Requirements 2.3**

### Property 6: Gate 1 always runs to completion before Gate 2 begins

For any Mission_Fixture and Learner_Code pair, the Ruwatan_Harness SHALL complete evaluation of Gate_1 before it begins evaluating any part of Gate_2, regardless of whether Gate_1 passes or fails.

**Validates: Requirements 3.1**

### Property 7: Every Benign_Case is executed exactly once

For any Mission_Fixture with one or more Benign_Cases, running Gate_1 SHALL execute every Benign_Case in the Sandbox_Frame exactly once.

**Validates: Requirements 3.2**

### Property 8: Gate 1 outcome reflects per-case matching

For any Mission_Fixture and Learner_Code pair, Gate_1 SHALL be marked passed if and only if every Benign_Case's actual output equals its expected value; when at least one Benign_Case's actual output differs from its expected value, Gate_1 SHALL be marked failed and the reported failing case SHALL be one whose actual output differs from its expected value.

**Validates: Requirements 3.3, 3.4**

### Property 9: Functionally-empty Learner_Code always fails Gate 1 with a fixed reason

For any Learner_Code string composed only of whitespace, only of JavaScript line/block comments, or empty, the Ruwatan_Harness SHALL mark Gate_1 as failed with `reason: 'no-functional-code'`.

**Validates: Requirements 3.5**

### Property 10: An uncaught error during a Benign_Case fails Gate 1 with that error's message

For any Benign_Case execution in which the Sandbox_Frame reports an uncaught error, the Ruwatan_Harness SHALL mark Gate_1 as failed and the reported error message SHALL equal the error message reported by the Sandbox_Frame.

**Validates: Requirements 3.6**

### Property 11: Gate 1 failure always skips Gate 2

For any Mission_Fixture and Learner_Code pair that causes Gate_1 to fail (by case mismatch, empty code, timeout, or thrown error), the Ruwatan_Harness SHALL NOT execute any Gate_2 step, and the returned Gate_2 `GateResult` SHALL have `evaluated: false`.

**Validates: Requirements 3.7**

### Property 12: Every Exploit_Payload is executed exactly once, and the runtime outcome is recorded only after all complete

For any Mission_Fixture with one or more Exploit_Payloads for which Gate_1 has passed, running Gate_2 SHALL execute every Exploit_Payload in the Sandbox_Frame exactly once, and the Gate_2 runtime outcome SHALL be recorded only after every Exploit_Payload execution has completed.

**Validates: Requirements 4.1, 4.4, 4.5**

### Property 13: Gate 2 runtime outcome reflects exploit marker observation

For any set of Exploit_Payload executions, the Gate_2 runtime outcome SHALL be neutralized/passed if and only if no payload's exploit marker was observed; when at least one payload's marker is observed, the Gate_2 runtime outcome SHALL be failed and the reported payload SHALL be one whose marker was observed.

**Validates: Requirements 4.2, 4.3**

### Property 14: AST sink check outcome is determined by warning presence, matching findings, and guard presence

For any `ScanResult` returned by `scan(learnerCode)` and any Mission_Curse, the AST sink check SHALL pass if and only if `warning` is `null`, no entry of `findings` has `curse` equal to the Mission_Curse, and (when the Mission_Fixture declares a `requiredGuard`) the guard construct is structurally present in the Learner_Code's AST; otherwise it SHALL fail and report the non-null `warning`'s `message`/`line`/`column`, or the matching finding's `cwe` and `pathNodeIds`-derived line numbers, or the missing-guard condition, as applicable.

**Validates: Requirements 5.2, 5.3, 5.4, 5.5**

### Property 15: Gate 2 passes if and only if both sub-checks pass

For any combination of runtime payload outcome (passed/failed) and AST sink check outcome (passed/failed), `Gate_2.passed` SHALL equal the logical AND of the two.

**Validates: Requirements 5.6, 5.7**

### Property 16: Diff_View is produced with a valid marker on every line, only once both gates pass

For any original source and Learner_Code pair for which Gate_1 and Gate_2 both pass, the Ruwatan_Harness SHALL generate a Diff_View in which every line's marker is one of `added`, `removed`, or `unchanged`; when either gate fails, no Diff_View SHALL be generated as part of the gate result flow that feeds the Verification_Receipt.

**Validates: Requirements 6.1, 6.3**

### Property 17: Verification_Receipt is generated if and only if both gates passed, with correct fields

For any Mission_Fixture and Learner_Code pair, the Ruwatan_Harness SHALL generate a Verification_Receipt containing exactly the mission's `missionId`, `cwe`, both `GateResult`s, an ISO 8601 `timestamp`, and a hash of the Learner_Code, if and only if both Gate_1 and Gate_2 passed; when either gate failed, no Verification_Receipt SHALL be generated.

**Validates: Requirements 6.2, 6.4**

### Property 18: Verification_Receipt JSON round-trip

For any valid Verification_Receipt object, serializing it with `JSON.stringify` and parsing the result with `JSON.parse` SHALL produce an object deeply equal to the original.

**Validates: Requirements 6.6**

### Property 19: Diff/patch round-trip

For any pair of original and patched multi-line source strings, applying the `removed` and `added` lines of the computed Diff_View to the original source SHALL reproduce the patched source exactly.

**Validates: Requirements 6.7**

### Property 20: Identical source yields an all-unchanged diff

For any multi-line source string, computing the Diff_View between the string and itself SHALL produce a Diff_View in which every line is marked `unchanged`.

**Validates: Requirements 6.8**

### Property 21: Verification is deterministic across repeated runs

For any Learner_Code and Mission_Fixture pair, given deterministic (mocked) Sandbox_Frame responses, running the Ruwatan_Harness twice SHALL produce `Gate_1.passed` and `Gate_2.passed` values that are equal between the two runs.

**Validates: Requirements 8.1**

### Property 22: Only the message carrying the current run token can determine a gate outcome

For any sequence of incoming result messages where at most one message carries the Ruwatan_Harness's current run token, only that message SHALL be able to set a `CaseOutcome` or influence a `GateResult`; every other message SHALL be discarded without changing gate state.

**Validates: Requirements 8.2, 8.3**

### Property 23: Static Ritual mode never executes code and always labels results static

For any Mission_Fixture whose `language` is not `javascript` or `jquery`, regardless of its source content, the Ruwatan_Harness SHALL NOT create a Sandbox_Frame or execute the Learner_Code, and both resulting `GateResult`s SHALL have `mode: 'static'`.

**Validates: Requirements 10.1, 10.2**

## Error Handling

- **Message spoofing / stale messages**: the Sandbox Runner's single `message` listener checks `event.source === session.frame.contentWindow` before checking `event.data.runToken === session.runToken`; failing either check discards the message with no state change and no thrown error (Requirements 1.4, 8.2, 8.3). This also neutralizes any message that might originate from a learner attempt to access `window.parent`/`window.top` from inside the sandboxed, opaque-origin frame: such access is blocked by the browser per the `sandbox` attribute semantics (Requirement 8.4), and even if a learner could somehow post a message, it would still be filtered by source/token exactly as above.
- **Timeout**: each case run registers a `setTimeout(1500)` (Requirement 2.1) tracked in `SandboxSession.pending`; whichever settles first (the matching `postMessage` or the timer) wins, and the loser is a no-op (the timer is cleared on message receipt per Requirement 2.3; the pending entry is deleted on timeout per Requirement 2.2 so a very late real response after a declared timeout is also safely ignored).
- **Sandbox_Frame creation failure**: `createSandboxFrame()` wraps `document.body.appendChild` in a try/catch; failure surfaces as a dedicated harness-level error state (not a `GateResult`) so the UI can render the retry control (Requirement 9.5, 9.6) without fabricating a fake failed gate result.
- **Uncaught error inside Benign_Case/Exploit_Payload execution**: the sandboxed script wraps the fixture's `run` logic in its own try/catch and reports `{ error: err.message }` over `postMessage`; the harness treats this as the case's outcome (Requirement 3.6) rather than letting an unhandled rejection propagate to the harness's own promise chain.
- **`scan()` internal/parse error**: per the `ast-curse-scanner` design, `scan()` itself never throws; a non-null `warning` is treated as an automatic Gate 2 AST-sink failure (Requirement 5.2) rather than a harness-level exception.
- **Non-JS/jQuery mission routed to Static Ritual mode**: `runRuwatan()` checks `fixture.language` before any Sandbox_Frame is created; Static Ritual mode calls only `scan()` (and, where applicable, future non-JS static analyzers out of this spec's scope) and never opens a sandbox (Requirement 10.1), with both `GateResult.mode` fields set to `'static'` (Requirement 10.2).
- **Receipt hashing failure**: `crypto.subtle.digest` is only called after both gates are confirmed passed; if the browser environment lacks `crypto.subtle` (non-HTTPS/non-secure context), `buildReceipt` throws a descriptive error that the UI surfaces as an error state rather than silently emitting a receipt with a missing hash, since Requirement 6.2 requires the hash field to always be present on a generated receipt.

## Testing Strategy

**Unit tests** (`tests/ruwatan/*.test.ts`, Vitest):
- Sandbox Runner: iframe created with `sandbox="allow-scripts"` and no `allow-same-origin` (Requirements 1.1, 1.2); communication goes only through `postMessage` (Requirement 1.3); no network call is made with Learner_Code during a run, mocking `fetch`/`XMLHttpRequest` (Requirement 1.6); timer is scheduled for 1500 ms on case start (Requirement 2.1).
- Gate 1: a representative Mission_Fixture where all Benign_Cases pass; one where a single case mismatches; empty/whitespace/comment-only Learner_Code; a case whose sandboxed execution throws.
- Gate 2: a representative fixture where all Exploit_Payloads are neutralized; one where a payload's marker fires; `scan()` mocked to return a non-null `warning`; `scan()` mocked to return a matching-curse finding; a `requiredGuard` present/absent pair.
- Receipt/Diff: building a receipt from a known passing pair and asserting field values and ISO 8601 timestamp format; diffing two small known source strings and asserting exact `DiffLine[]` output.
- Static Ritual routing: a fixture with `language: 'php'` never triggers Sandbox_Frame creation (spy on `document.body.appendChild`/the sandbox module's frame factory).
- `scan()` not called with `eval`/`new Function`/`vm` anywhere in the harness module's own source (Requirement 5.8) via a source-level static check, consistent with the Zero Server RCE Rule and the ast-curse-scanner spec's own Zero-Server-RCE guarantee.

**Integration tests** (per curated Mission_Fixture, 1-3 fixtures per curse, Requirements 7.1-7.3):
- Reference_Patch of each fixture: both gates pass; median of 20 runs completes in under 200 ms (benchmark-style, not a hard runtime assertion inside `runRuwatan()` itself, mirroring the `<=50ms` benchmark approach in the `ast-curse-scanner` design).
- Unmodified vulnerable source of each fixture: Gate_1 passes (feature still works), Gate_2 fails (vulnerability still present) — this is the Dual-Gate anti-cheat baseline from the security-pedagogy steering.
- `window.parent`/`window.top`/parent-document access attempt from inside the Sandbox_Frame is blocked by the opaque origin, and the harness's recorded gate outcome is unaffected (Requirement 8.4), run in a real or headless-browser environment since this exercises actual iframe sandboxing semantics rather than application logic.

**Component tests** (`tests/ruwatan/ui/*.test.tsx`, Vitest + React Testing Library, Requirements 9.1-9.7):
- Loading state shown on activation and cleared once both `GateResult`s settle; control disabled while running; failed-gate reason rendered in `#C83E2B`; passed-both Diff_View/Receipt rendered in `#3B8C6E`; Sandbox_Frame-creation-failure error state with a retry control that starts a new run; `[ PERFORM RUWATAN ]` control's focus-visible style includes `outline: 2px solid #C99A49`.

**Property-based tests** (using `fast-check`, added as a dev dependency — not yet present in `package.json`, consistent with the `ast-curse-scanner` design's same addition; minimum 100 iterations per property, run via `vitest run`):
- A fixture/response generator (`tests/ruwatan/generators.ts`) builds random `MissionFixture`-shaped objects (random Benign_Case/Exploit_Payload counts and content), random mocked Sandbox_Frame response sequences (success, timeout, thrown error, varying delay), random `ScanResult`-shaped values (warning present/absent, findings present/absent/matching), and random multi-line source string pairs for diff testing. The Sandbox Runner is exercised against a mocked `iframe`/`postMessage` channel (fake timers for the 1500 ms timeout) so tests remain fast and deterministic; this mocking is necessary because real iframe timing is not itself the property under test (the harness's own filtering/timeout/ordering logic is).
- Each property below is implemented as exactly one `fc.test`/`fc.assert` property test tagged with its design property number:
  - **Feature: ruwatan-harness, Property 1: Foreign-source messages are discarded**
  - **Feature: ruwatan-harness, Property 2: Sandbox_Frame is always removed after a run**
  - **Feature: ruwatan-harness, Property 3: Each run gets a fresh, distinct Sandbox_Frame and run token**
  - **Feature: ruwatan-harness, Property 4: Timeout failure is reported on the gate awaiting a response**
  - **Feature: ruwatan-harness, Property 5: An on-time response cancels the timeout**
  - **Feature: ruwatan-harness, Property 6: Gate 1 always runs to completion before Gate 2 begins**
  - **Feature: ruwatan-harness, Property 7: Every Benign_Case is executed exactly once**
  - **Feature: ruwatan-harness, Property 8: Gate 1 outcome reflects per-case matching**
  - **Feature: ruwatan-harness, Property 9: Functionally-empty Learner_Code always fails Gate 1 with a fixed reason**
  - **Feature: ruwatan-harness, Property 10: An uncaught error during a Benign_Case fails Gate 1 with that error's message**
  - **Feature: ruwatan-harness, Property 11: Gate 1 failure always skips Gate 2**
  - **Feature: ruwatan-harness, Property 12: Every Exploit_Payload is executed exactly once, and the runtime outcome is recorded only after all complete**
  - **Feature: ruwatan-harness, Property 13: Gate 2 runtime outcome reflects exploit marker observation**
  - **Feature: ruwatan-harness, Property 14: AST sink check outcome is determined by warning presence, matching findings, and guard presence**
  - **Feature: ruwatan-harness, Property 15: Gate 2 passes if and only if both sub-checks pass**
  - **Feature: ruwatan-harness, Property 16: Diff_View is produced with a valid marker on every line, only once both gates pass**
  - **Feature: ruwatan-harness, Property 17: Verification_Receipt is generated if and only if both gates passed, with correct fields**
  - **Feature: ruwatan-harness, Property 18: Verification_Receipt JSON round-trip**
  - **Feature: ruwatan-harness, Property 19: Diff/patch round-trip**
  - **Feature: ruwatan-harness, Property 20: Identical source yields an all-unchanged diff**
  - **Feature: ruwatan-harness, Property 21: Verification is deterministic across repeated runs**
  - **Feature: ruwatan-harness, Property 22: Only the message carrying the current run token can determine a gate outcome**
  - **Feature: ruwatan-harness, Property 23: Static Ritual mode never executes code and always labels results static**
- Property 14 reuses `CurseFinding`/`ParseWarning`-shaped generators compatible with the `ast-curse-scanner` spec's own public types so the mocked `scan()` return values stay representative of real scanner output.
- Property 21 mocks all Sandbox_Frame responses deterministically (no real timers, no real iframe) so the only source of possible non-determinism under test is the harness's own orchestration logic, not browser scheduling jitter.
