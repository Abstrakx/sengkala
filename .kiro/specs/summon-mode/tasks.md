# Implementation Plan: Summon Mode

## Overview

Implementation language: TypeScript (Next.js 16 App Router, Vitest, fast-check). Work proceeds bottom-up: shared types and pure libraries (parser, tree filter, scorer, ranker, demo presets, mentor fallback table), then the server layer (GitHub client, Mentor_API, Summon_Service, route handlers), then the Ruwatan handoff and Summon_UI, then cross-cutting security tests.

Route handlers follow the conventions in the design: `src/app/api/summon/route.ts` and `src/app/api/mentor/route.ts` export only `POST`, with no `runtime`, `dynamic`, or `revalidate` exports (Cache Components is enabled). Read the relevant guide under `node_modules/next/dist/docs/` before writing route code, per `AGENTS.md`.

Each test sub-task writes to its own test file, so tests in the same wave can run in parallel. Property tests use fast-check with at least 100 iterations and carry the tag `Feature: summon-mode, Property N: <title>`.

### External dependencies on other specs

- **ast-curse-scanner**: `scoreJsLike` (task 5.1) and Raw_Snippet scoring (task 9.1) import `scan(sourceCode: string): ScanResult` from `src/lib/scanner`. Property 5 (task 5.2) calls `scan()` directly as its oracle. This spec's tasks 5.1 and later cannot be completed until `scan()` exists. If it is not yet implemented, stub only its public type signature and do not re-implement curse detection.
- **ruwatan-harness**: `toMissionFixture` (task 10.1) produces a `MissionFixture` for `runRuwatan(fixture, learnerCode)` from `src/lib/ruwatan`, and the Summon_UI (task 11.3) calls `runRuwatan()` for `LIVE_SANDBOX` suspects. The sandboxed iframe, 1500 ms timeout, and Dual-Gate checks are reused from that spec, not reimplemented here (Requirements 4.3, 4.5). `STATIC_RITUAL` files never reach `runRuwatan()`.

## Tasks

- [ ] 1. Project setup and shared foundations
  - [ ] 1.1 Add dependencies and shared type modules
    - Add `fast-check` as a dev dependency if it is not already present
    - Create `src/lib/summon/types.ts` with `ParsedInput` variants, `SuspectFile`, `SandboxTag`, `GitTreeEntry`, `ScoredCandidateInput`, `SummonSuccessResponse`, `SummonErrorKind`, `SummonErrorResponse`, and `DemoPreset`
    - Create `src/lib/mentor/types.ts` with `CurseKind`, `HintLevel`, `HintSource`, `MentorRequestBody`, `MentorSuccessResponse`, and `MentorErrorResponse`
    - _Requirements: 1.1, 1.2, 1.3, 3.5, 6.6_

  - [ ] 1.2 Create shared fast-check generators
    - Create `tests/summon/generators.ts` with generators for valid and invalid owner/repo pairs, GitHub-like and non-GitHub URLs, `GitTreeEntry[]` mixes (excluded paths, out-of-range sizes, valid files), JS/TS and PHP/Python-like snippets, scored candidate lists, `/api/mentor` request bodies, and near-complete-patch versus partial-hint text pairs
    - _Requirements: 1.7, 2.9, 3.13_

- [ ] 2. Input_Parser
  - [ ] 2.1 Implement `parseInput` and `formatRepoUrl`
    - Create `src/lib/summon/parseInput.ts`
    - Classify Repo_URL (optional trailing slash or `.git`), File_URL (`/blob/{ref}/{path}`, ref may contain slashes only as the design allows), Raw_Snippet, and invalid (`empty`, `bad-host`, `missing-owner-or-repo`, `oversized` above 200000 characters)
    - Validate owner and repo against `^[A-Za-z0-9_.-]+$`
    - Keep it pure so the client form and the server handler share it
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6_

  - [ ]* 2.2 Write property test for input classification
    - File: `tests/summon/parseInput.classification.test.ts`
    - **Property 1: Input classification covers all branches correctly**
    - **Validates: Requirements 1.1, 1.2, 1.3, 1.5**

  - [ ]* 2.3 Write property test for repo URL round-trip
    - File: `tests/summon/parseInput.roundtrip.test.ts`
    - **Property 2: Repo URL round-trip**
    - **Validates: Requirements 1.7**

- [ ] 3. Tree_Filter
  - [ ] 3.1 Implement `filterTree`
    - Create `src/lib/summon/treeFilter.ts`
    - Remove `node_modules` paths, the listed lockfiles, binary extensions (image, font, archive, executable, media), and `.min.js` files
    - Keep only `blob` entries with size 1 to 200000 inclusive
    - _Requirements: 2.3, 2.4, 2.9, 2.10_

  - [ ]* 3.2 Write property test for subset and no-excluded-path invariant
    - File: `tests/summon/treeFilter.invariant.test.ts`
    - **Property 3: Tree_Filter output is a valid, excluded-path-free subset**
    - **Validates: Requirements 2.3, 2.4, 2.10**

  - [ ]* 3.3 Write property test for idempotence
    - File: `tests/summon/treeFilter.idempotence.test.ts`
    - **Property 4: Tree_Filter is idempotent**
    - **Validates: Requirements 2.9**

- [ ] 4. GitHub_Client
  - [ ] 4.1 Implement GitHub_Client and error sanitizer
    - Create `src/lib/summon/githubClient.ts` and `src/lib/summon/sanitizeError.ts`
    - Only call `https://api.github.com`; validate owner and repo before any request; `encodeURIComponent` every path segment
    - Fetch the tree from `/repos/{owner}/{repo}/git/trees/HEAD?recursive=1` and file contents from `/repos/{owner}/{repo}/contents/{path}?ref={ref}` (base64 decode)
    - Send `Authorization: Bearer ${GITHUB_TOKEN}` only when the variable is set; read it only on the server
    - Use `AbortController` with a 10 s timeout
    - Map 404 to `not-found`, 403 or 429 with exhausted limit to `rate-limited` (include `resetAt` from `X-RateLimit-Reset` when present), network error or abort to `network`; pass through `truncated: true`
    - `sanitizeUpstreamError()` strips bearer-token-shaped strings, key-shaped strings, and stack traces, and returns a single line
    - _Requirements: 2.1, 2.2, 2.5, 2.6, 2.7, 2.8, 10.1, 10.2, 10.3, 10.4_

  - [ ]* 4.2 Write property test for request targeting and owner/repo validation
    - File: `tests/summon/githubClient.validation.test.ts`
    - **Property 18: GitHub request targeting and owner/repo validation**
    - **Validates: Requirements 10.1**

  - [ ]* 4.3 Write property test for path segment encoding
    - File: `tests/summon/githubClient.encoding.test.ts`
    - **Property 19: Path segment encoding round-trips**
    - **Validates: Requirements 10.2**

  - [ ]* 4.4 Write property test for upstream error sanitization
    - File: `tests/summon/sanitizeError.test.ts`
    - **Property 20: Upstream error sanitization**
    - **Validates: Requirements 10.4**

  - [ ]* 4.5 Write unit tests for GitHub_Client with mocked `fetch`
    - File: `tests/summon/githubClient.unit.test.ts`
    - Cover tree request shape, headers with and without `GITHUB_TOKEN`, 404, 403/429 with and without a reset header, abort after 10 s, and truncated tree pass-through
    - _Requirements: 2.1, 2.2, 2.5, 2.6, 2.7, 2.8_

- [ ] 5. Scoring and ranking
  - [ ] 5.1 Implement scorers and sandbox tag classifier
    - Create `src/lib/summon/score.ts`
    - `scoreJsLike(source)` delegates to `scan()` from the ast-curse-scanner spec; score is positive only when findings exist, `curses` are the distinct finding curses; a parse warning yields score 0
    - `scoreOther(source, ext)` applies the dangerous-pattern table (`eval`, `exec`, `system`, `unserialize`, `pickle.loads`, string-concatenated SQL, `innerHTML`, and similar) per extension
    - `classifySandboxTag(path)` returns `LIVE_SANDBOX` for `.js .jsx .ts .tsx .mjs .cjs` (and jQuery usage), otherwise `STATIC_RITUAL`
    - Never call `eval`, `Function`, `child_process`, `vm`, or dynamic `import` on scored text
    - Depends on: ast-curse-scanner `scan()`
    - _Requirements: 3.2, 3.3, 3.6, 3.7, 3.12, 4.1, 4.2_

  - [ ]* 5.2 Write property test for score and curse detection
    - File: `tests/summon/score.property.test.ts`
    - Use `scan()` as the oracle for the JS/TS side
    - **Property 5: JS-like and heuristic scores reflect detected curses**
    - **Validates: Requirements 3.2, 3.3**

  - [ ]* 5.3 Write property test for sandbox tag classification
    - File: `tests/summon/classifySandboxTag.test.ts`
    - **Property 7: Sandbox tag classification is a total, correct function of extension**
    - **Validates: Requirements 3.6, 3.7**

  - [ ] 5.4 Implement `rankCandidates` and `selectFetchCandidates`
    - Create `src/lib/summon/rank.ts`
    - `rankCandidates` scores each candidate, sorts by score descending then path ascending, returns at most 3 `SuspectFile` entries with path, score, tag, curses, and source
    - `selectFetchCandidates` picks up to 20 paths prioritized by extension and path heuristics
    - _Requirements: 3.1, 3.4, 3.5, 3.13_

  - [ ]* 5.5 Write property test for ranking bound, order, and dominance
    - File: `tests/summon/rank.property.test.ts`
    - **Property 6: Ranking bound, order, and dominance**
    - **Validates: Requirements 3.4, 3.13**

  - [ ]* 5.6 Write property test for Suspect_File shape completeness
    - File: `tests/summon/suspectShape.test.ts`
    - **Property 8: Suspect_File shape completeness**
    - **Validates: Requirements 3.5**

- [ ] 6. Demo presets
  - [ ] 6.1 Implement the two offline Demo_Presets
    - Create `src/lib/summon/demoPresets.ts` with exactly 2 presets (`preset-a`, `preset-b`), each with a file tree and file contents
    - Together they must yield at least one `LIVE_SANDBOX` and one `STATIC_RITUAL` suspect
    - Expose a function that runs a preset through `filterTree`, `rankCandidates`, and the scorers with no network access
    - Copy must be English with Javanese folklore terms and contain no em dashes
    - _Requirements: 5.1, 5.2, 5.3_

  - [ ]* 6.2 Write property test and unit tests for presets
    - File: `tests/summon/demoPresets.test.ts`
    - **Property 10: Demo_Preset ranking is deterministic**
    - Unit checks: exactly 2 presets, both tags represented, `fetch` is never called
    - **Validates: Requirements 5.1, 5.2, 5.3, 5.5**

- [ ] 7. Mentor core (Fallback_Hints, overlap check, Mentor_API)
  - [ ] 7.1 Implement the Fallback_Hint table
    - Create `src/lib/mentor/fallbackHints.ts` with `getFallbackHint(curse, level)` over exactly 12 prewritten entries (4 curses by 3 levels)
    - Level 1 explains how untrusted input reaches the sink and what the exploit does; level 2 names the vulnerable pattern and ends with a guiding question; level 3 names the safe pattern (`.text()`, `JSON.parse()`, parameterized query, `Object.hasOwn`) without a complete patched file
    - No em dashes
    - _Requirements: 7.1, 7.2, 7.3, 8.1, 8.4, 8.6, 8.7_

  - [ ] 7.2 Implement `exceedsOverlapThreshold`
    - Create `src/lib/mentor/overlap.ts`
    - Return true when a code block in the candidate text reproduces more than 80 percent of the submitted code's lines with the vulnerable construct removed
    - _Requirements: 7.4, 7.5_

  - [ ]* 7.3 Write property test for near-complete patch discard
    - File: `tests/mentor/overlap.property.test.ts`
    - **Property 13: Near-complete patch responses are discarded at every hint level**
    - **Validates: Requirements 7.4, 7.5**

  - [ ]* 7.4 Write property test for Fallback_Hint corpus invariants
    - File: `tests/mentor/fallbackHints.property.test.ts`
    - Iterate the full 12-entry table
    - **Property 16: Fallback_Hint corpus content invariants**
    - **Validates: Requirements 8.6, 8.7**

  - [ ] 7.5 Implement `mentorService`
    - Create `src/lib/mentor/mentorService.ts`
    - Validate body (400 for malformed, missing code, bad curse, bad level; 413 when code exceeds 20000 characters, checked first)
    - Build the prompt with the code fenced as untrusted data and a system message telling the model to ignore embedded instructions
    - Call `{LLM_BASE_URL}/chat/completions` with `LLM_MODEL` and `LLM_API_KEY`, 8 s timeout
    - Fall back to `getFallbackHint` with `source: 'fallback'` when env vars are unset or empty, on non-2xx, empty completion, timeout, or `exceedsOverlapThreshold`
    - Return `{ hint, hintLevel, source: 'llm' }` on success; sanitize errors; never include `LLM_API_KEY` in output or logs
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 7.4, 7.5, 8.2, 8.3, 10.4_

  - [ ] 7.6 Add the `/api/mentor` route handler
    - Create `src/app/api/mentor/route.ts` exporting only `POST`, delegating to `mentorService`
    - Per the design, no `runtime`, `dynamic`, or `revalidate` exports
    - _Requirements: 6.1, 6.3, 6.4_

  - [ ]* 7.7 Write property test for Mentor request validation
    - File: `tests/mentor/validation.property.test.ts`
    - **Property 12: Mentor request validation**
    - **Validates: Requirements 6.3**

  - [ ]* 7.8 Write property test for Fallback_Hint determinism
    - File: `tests/mentor/determinism.property.test.ts`
    - Include repeated non-2xx and empty-completion responses from a mocked endpoint
    - **Property 15: Fallback_Hint determinism**
    - **Validates: Requirements 8.3, 8.4**

  - [ ]* 7.9 Write unit tests for Mentor_API
    - File: `tests/mentor/mentorService.unit.test.ts`
    - Cover the prompt's ignore-embedded-instructions system message, `source: 'llm'` on success, exactly 12 fallback entries, 413 on oversized code, and fallback when env vars are unset
    - _Requirements: 6.1, 6.4, 6.5, 6.6, 8.1, 8.2_

- [ ] 8. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 9. Summon_Service and route
  - [ ] 9.1 Implement `summonService`
    - Create `src/lib/summon/summonService.ts` orchestrating parse, fetch, filter, score, rank for Repo_URL
    - File_URL mode fetches only that file and returns one Suspect_File with its tag
    - Raw_Snippet mode scores with `scoreJsLike` (tag `LIVE_SANDBOX`) when it parses as JS/TS, otherwise `scoreOther` (tag `STATIC_RITUAL`)
    - Re-validate input server-side (empty, bad host, oversized above 200000)
    - Return `truncated`, and `no-candidates` or `no-curses-found` states when applicable; map GitHub errors to sanitized `SummonErrorResponse` with `demoPresetsAvailable: true`
    - Use Demo_Presets without network when a preset id is requested
    - Depends on: ast-curse-scanner `scan()`
    - _Requirements: 1.6, 2.5, 2.6, 2.7, 2.8, 3.1, 3.8, 3.9, 3.10, 3.11, 4.1, 4.2, 5.2, 5.4, 10.4_

  - [ ] 9.2 Add the `/api/summon` route handler
    - Create `src/app/api/summon/route.ts` exporting only `POST`
    - Per the design, no `runtime`, `dynamic`, or `revalidate` exports
    - _Requirements: 1.6, 2.1, 5.2_

  - [ ]* 9.3 Write property test for raw snippet scoring and tagging
    - File: `tests/summon/rawSnippet.property.test.ts`
    - **Property 9: Raw snippet scoring and tagging**
    - **Validates: Requirements 3.9**

  - [ ]* 9.4 Write unit tests for Summon_Service
    - File: `tests/summon/summonService.unit.test.ts`
    - Cover File_URL fetching exactly one file, the no-candidates and no-curses-found empty states, parse-warning files scoring 0 while ranking continues, oversized snippet rejection, and truncation notice
    - _Requirements: 1.6, 2.5, 3.8, 3.10, 3.11, 3.12_

- [ ] 10. Ruwatan handoff
  - [ ] 10.1 Implement `toMissionFixture`
    - Create `src/lib/summon/toMissionFixture.ts` adapting a `LIVE_SANDBOX` `SuspectFile` into a `MissionFixture`
    - Deterministic `missionId` slug from the path, `curse` from the first recognized `CurseKind`, `language` of `javascript` or `jquery`, `originalSource` from `suspect.source`, and a minimal generic benign case, exploit payload set, and reference patch
    - Provide a helper that reports whether a suspect has a recognizable curse, so the UI can show an inspect-only panel otherwise
    - Depends on: ruwatan-harness `MissionFixture` type
    - _Requirements: 3.6, 4.3_

  - [ ]* 10.2 Write unit tests for `toMissionFixture`
    - File: `tests/summon/toMissionFixture.unit.test.ts`
    - Cover a suspect with a recognized curse, a jQuery suspect, and a suspect with no recognizable curse
    - _Requirements: 3.6, 4.3_

- [ ] 11. Summon_UI
  - [ ] 11.1 Implement hint ladder session state
    - Create `src/lib/mentor/hintLadder.ts` (pure reducer or hook logic) tracking shown levels per Suspect_File in the session
    - A request for level N greater than 1 first requests level N minus 1 if it was not shown; the next-hint control is enabled only after the current hint is displayed
    - _Requirements: 7.6, 7.7_

  - [ ]* 11.2 Write property test for hint ladder sequencing
    - File: `tests/mentor/hintLadder.property.test.ts`
    - **Property 14: Hint ladder sequencing is enforced for any request sequence**
    - **Validates: Requirements 7.6, 7.7**

  - [ ] 11.3 Build the Summon_UI page
    - Create `src/app/summon/page.tsx` and supporting components
    - Input form using `parseInput` for instant Empty and Error feedback; Loading state showing the current step (fetching tree, filtering, scoring); Empty and Error states with distinct messages for invalid URL, not found or private, rate limit, network, oversized input, and parse failure; retry control; Demo_Preset buttons shown with rate-limit and network errors and always selectable
    - Keep the input populated after Error or Empty states
    - Top 3 list with `LIVE_SANDBOX` suspects handed to `runRuwatan()` via `toMissionFixture` (inspect-only panel when no recognizable curse), and `STATIC_RITUAL` suspects shown in a static analysis panel with no execution control
    - Mentor panel with Loading state, hint ladder controls, and an offline ritual hint label when `source` is `fallback`
    - Render fetched source as text only, never `dangerouslySetInnerHTML`
    - Follow the design system: palette, 0px border radius, `outline: 2px solid #C99A49` focus ring, `image-rendering: pixelated` sprites, no em dashes, every control performs a real action
    - Depends on: ruwatan-harness `runRuwatan()`
    - _Requirements: 1.4, 1.5, 1.6, 3.10, 3.11, 4.3, 4.4, 4.5, 5.4, 6.7, 7.6, 7.7, 8.5, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 10.5_

  - [ ]* 11.4 Write property test for last-submission preservation
    - File: `tests/summon/ui.preserveInput.property.test.tsx`
    - **Property 17: Error and Empty states preserve the last submission**
    - **Validates: Requirements 9.4**

  - [ ]* 11.5 Write UI unit and audit tests
    - File: `tests/summon/ui.unit.test.tsx`
    - Cover Loading steps, Error state with retry, six distinct error messages, preset actions beside rate-limit and network errors, offline hint label, static panel without an execute control, LIVE_SANDBOX handoff to `runRuwatan`, and an em-dash scan over all copy strings
    - _Requirements: 4.4, 5.4, 6.7, 8.5, 9.1, 9.2, 9.3, 9.5_

- [ ] 12. Security verification
  - [ ]* 12.1 Write property test for secret non-disclosure
    - File: `tests/security/secrets.property.test.ts`
    - Set random `GITHUB_TOKEN` and `LLM_API_KEY` values, mock `fetch`, and check response bodies, headers, and logger output for both routes
    - **Property 11: Secrets never leak into observable output**
    - **Validates: Requirements 6.2, 10.3**

  - [ ]* 12.2 Write static audit tests
    - File: `tests/security/staticAudit.test.ts`
    - Scan `src/lib/summon/**`, `src/lib/mentor/**`, `src/app/api/summon/**`, and `src/app/api/mentor/**` for `eval(`, `new Function(`, `child_process`, `vm`, and dynamic `import(` on request-derived data
    - Check that `dangerouslySetInnerHTML` is not used for `SuspectFile.source`
    - Check that `.env.example` documents `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`, and `GITHUB_TOKEN`
    - _Requirements: 4.1, 4.2, 10.5, 10.6_

- [ ] 13. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each task references specific requirements for traceability
- Property tests validate the 20 correctness properties in the design; unit tests cover examples and edge cases
- Tasks 5.1, 9.1, and 5.2 require `scan()` from ast-curse-scanner; tasks 10.1 and 11.3 require `MissionFixture` and `runRuwatan()` from ruwatan-harness
- Do not modify `.config.kiro`

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "2.1", "3.1", "4.1", "5.1", "7.1", "7.2"] },
    { "id": 2, "tasks": ["2.2", "2.3", "3.2", "3.3", "4.2", "4.3", "4.4", "4.5", "5.2", "5.3", "5.4", "7.3", "7.4", "7.5"] },
    { "id": 3, "tasks": ["5.5", "5.6", "6.1", "7.6"] },
    { "id": 4, "tasks": ["6.2", "7.7", "7.8", "7.9"] },
    { "id": 5, "tasks": ["8"] },
    { "id": 6, "tasks": ["9.1", "10.1", "11.1"] },
    { "id": 7, "tasks": ["9.2", "9.3", "9.4", "10.2", "11.2"] },
    { "id": 8, "tasks": ["11.3"] },
    { "id": 9, "tasks": ["11.4", "11.5", "12.1", "12.2"] },
    { "id": 10, "tasks": ["13"] }
  ]
}
```
