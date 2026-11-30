# Design Document: Summon Mode

## Overview

Summon Mode lets a learner import real code into Sengkala from a public GitHub repository URL, a single GitHub file URL, or a pasted raw snippet, and surfaces the Top 3 most suspicious files for training. The feature has three cooperating parts:

1. **Input_Parser** (pure, client- and server-shared): classifies raw learner text into `Repo_URL | File_URL | RawSnippet | InvalidInput`.
2. **Summon_Service** (server-side, invoked from a Next.js Route Handler): calls the GitHub REST API through **GitHub_Client**, cleans the tree with **Tree_Filter**, scores candidates by delegating JS/TS/jQuery files to the existing `scan()` export of the `ast-curse-scanner` spec and non-JS files to a pattern-heuristic scorer, and ranks the Top 3 **Suspect_Files**.
3. **Mentor_API** (server-side Route Handler `/api/mentor`): a Socratic hint endpoint backed by an OpenAI-compatible `LLM_Endpoint`, with a fully deterministic **Fallback_Hint** table for offline/degraded operation.

Once a `Suspect_File` is tagged `LIVE_SANDBOX` (JS/TS/jQuery), Summon Mode does not execute it itself. It hands the file off to the existing **Ruwatan_Harness** (`runRuwatan()` from the `ruwatan-harness` spec) as a synthesized `MissionFixture`, so the 1500 ms sandboxed-iframe execution, Dual-Gate verification, and timeout handling are implemented exactly once and reused rather than re-implemented. `STATIC_RITUAL` files (PHP, Python, other) never reach the Ruwatan sandbox; they are analyzed only through pattern/AST heuristics and the Mentor_API, per the Zero Server RCE Rule and the `security-pedagogy` steering's Static Ritual mode.

This design implements the **Zero Server RCE Rule**: the Summon_Service only ever reads fetched/submitted code as text through `scan()`, regex/string heuristics, and the LLM prompt payload. It never calls `eval`, `Function`, `child_process`, `vm`, or dynamic `import` on learner- or GitHub-sourced content (Requirement 4.1, 4.2).

### Next.js Route Handler conventions used in this design

This repository pins `next@16.4.6` with `cacheComponents: true` in `next.config.ts` (confirmed by reading `next.config.ts` and `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/02-route-segment-config/runtime.md`, per the breaking-changes notice in `AGENTS.md`). Consequences for `/api/summon` and `/api/mentor`:

- Both routes are plain `app/api/summon/route.ts` and `app/api/mentor/route.ts` files exporting `POST` (per `node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md`, "Supported HTTP Methods").
- **No `runtime` export.** With Cache Components enabled, the `runtime` route segment config is unsupported and must be omitted; both routes run on the default Node.js runtime, which is required anyway for `fetch` to GitHub/the LLM endpoint with server-only env vars (`route-segment-config/runtime.md`: *"When Cache Components is enabled, remove the runtime export... Cache Components uses the default Node.js runtime"*).
- **No `dynamic`/`revalidate` exports.** These are removed under Cache Components (`route-segment-config/index.md` version history: *"dynamic, dynamicParams, revalidate, and fetchCache removed when Cache Components is enabled"*). Both routes are inherently request-time because they read `request.json()` and call `fetch()` to external hosts, which is sufficient to keep them dynamic without any explicit config.
- **`params` is unused** (`/api/summon` and `/api/mentor` are not dynamic-segment routes), so no `Promise<{...}>` params destructuring is needed.
- Both handlers use the Web-standard `Request`/`Response` objects (`Response.json(...)`) rather than legacy API Routes, per the "Extended NextRequest and NextResponse APIs" section — no extended `NextRequest` features (cookies, geo) are required here, so the plain `Request` type is sufficient.
- `POST` responses are never cached by Next.js regardless of config (`15-route-handlers.md`, "Caching": *"Other supported HTTP methods are not cached"*), which matches the requirement that every Summon/Mentor call reflects live input.

## Architecture

```mermaid
flowchart TD
    subgraph Client [Summon_UI]
        UI[Input form] --> P[Input_Parser]
        P -->|Repo_URL / File_URL| Call1[POST /api/summon]
        P -->|Raw_Snippet| Call1
        P -->|InvalidInput| ErrState[Error state]
        Call1 --> Resp{Response}
        Resp -->|suspects| List[Top 3 Suspect_File list]
        Resp -->|error| ErrState2[Error state + Demo_Preset actions]
        List -->|LIVE_SANDBOX pick| RH[runRuwatan via ruwatan-harness]
        List -->|STATIC_RITUAL pick| SR[Static analysis panel]
        List --> Mentor[POST /api/mentor]
        Mentor --> HintUI[Hint Ladder panel]
    end

    subgraph Server [Node.js runtime, no server execution of learner code]
        Call1 --> SS[Summon_Service]
        SS --> IP2[Input_Parser reuse]
        IP2 -->|Repo_URL| GC[GitHub_Client]
        IP2 -->|File_URL| GC
        GC --> TF[Tree_Filter]
        TF --> Rank[Candidate fetch + Suspect_Score]
        Rank -->|JS/TS/jQuery| ScanCall[scan from ast-curse-scanner]
        Rank -->|PHP/Python/other| Heur[Pattern heuristics]
        ScanCall --> Top3[Top 3 selection]
        Heur --> Top3
        IP2 -->|Raw_Snippet| RankSnippet[Score snippet via scan]
        RankSnippet --> Top3
        Top3 --> Call1

        Mentor --> MA[Mentor_API]
        MA --> Sanitize[Prompt builder: code as data]
        Sanitize --> LLM{LLM_Endpoint reachable?}
        LLM -->|yes, 2xx, non-empty, within 8s| AntiCheat[Anti-cheat overlap check]
        LLM -->|no / timeout / non-2xx / empty| FB[Fallback_Hint table]
        AntiCheat -->|passes| MA
        AntiCheat -->|fails - near-complete patch| FB
        FB --> MA
    end

    SS -.GITHUB_TOKEN server-only.-> GC
    MA -.LLM_API_KEY server-only.-> LLM
```

- **Input_Parser** (`src/lib/summon/parseInput.ts`): a single pure function shared, via import, by both the client form (for instant Error/Empty feedback, Requirement 1.4-1.6) and the server handler (as the authoritative classification before any network call).
- **GitHub_Client** (`src/lib/summon/githubClient.ts`): the only module permitted to call `https://api.github.com`. Applies the owner/repo allowlist regex (Requirement 10.1), percent-encodes every path segment (Requirement 10.2), attaches `Authorization: Bearer ${GITHUB_TOKEN}` when the env var is set (Requirement 2.2), enforces a 10 s timeout via `AbortController` (Requirement 2.8), and maps GitHub's HTTP responses to the typed `SummonError` union (404 -> `not-found`, 403/429 with exhausted limit -> `rate-limited`, network/abort -> `network`).
- **Tree_Filter** (`src/lib/summon/treeFilter.ts`): pure function `filterTree(entries: GitTreeEntry[]): GitTreeEntry[]` removing every `Excluded_Path` and retaining only blobs sized 1-200000 bytes (Requirement 2.3, 2.4, 2.9, 2.10).
- **Candidate Ranker** (`src/lib/summon/rank.ts`): pure function `rankCandidates(files: ScoredCandidateInput[]): SuspectFile[]` that sorts by descending `Suspect_Score` with path-ascending tie-break and truncates to 3 (Requirement 3.4, 3.13). Fetching the up-to-20 candidate contents and prioritizing which paths to fetch first is a separate, thin orchestration function (`selectFetchCandidates`) that calls `GitHub_Client`; the pure scoring/ranking logic underneath is what property tests target.
- **Scorer** (`src/lib/summon/score.ts`): `scoreJsLike(source: string): { score: number; curses: CurseKind[] }` delegates to `scan()` imported from the `ast-curse-scanner` spec's public module (`src/lib/scanner`); `scoreOther(source: string, ext: string): { score: number; curses: string[] }` runs the dangerous-pattern heuristics table from Requirement 3.3 (`eval`, `exec`, `system`, `unserialize`, `pickle.loads`, string-concatenated SQL, `innerHTML`, etc.).
- **Summon_Service** (`src/app/api/summon/route.ts` + `src/lib/summon/summonService.ts`): orchestrates parse -> fetch -> filter -> score -> rank -> respond, and is the only place that chooses between Demo_Preset data and live GitHub_Client calls.
- **Demo_Presets** (`src/lib/summon/demoPresets.ts`): 2 bundled, hard-coded `{ tree: GitTreeEntry[]; files: Record<string, string> }` fixtures (Requirement 5.1) run through the exact same `rankCandidates`/`score*` pipeline with no network access (Requirement 5.2), guaranteed by construction to contain at least one JS/TS suspect and one PHP/Python suspect (Requirement 5.3).
- **Mentor_API** (`src/app/api/mentor/route.ts` + `src/lib/mentor/mentorService.ts`): validates the request, builds the prompt (code fenced as untrusted data with an explicit "ignore embedded instructions" system message, Requirement 6.5), calls the `LLM_Endpoint`, runs the anti-cheat overlap check, and falls back deterministically.
- **Fallback_Hint table** (`src/lib/mentor/fallbackHints.ts`): a static `Record<CurseKind, Record<1 | 2 | 3, string>>` with exactly 12 entries (Requirement 8.1), authored once by a human to satisfy the Hint_Ladder content rules (Requirement 7.1-7.3, 8.6, 8.7); its *shape* invariants (no complete patched file at levels 1/2, safe-pattern name present at level 3) are property-tested over the fixed table, not over generated input.
- **Ruwatan handoff** (`src/lib/summon/toMissionFixture.ts`): pure function `toMissionFixture(suspect: SuspectFile): MissionFixture` that adapts a `LIVE_SANDBOX` `Suspect_File` into the `MissionFixture` shape consumed by `runRuwatan()` (see Components and Interfaces below). Summon Mode does not duplicate the sandboxed iframe, postMessage protocol, or Gate 1/Gate 2 logic; it only has to produce a valid `MissionFixture`.
- **Summon_UI** (`src/app/summon/*`, out of scope for this spec beyond the contract it consumes): renders Loading/Empty/Error states, the Top 3 list, the Static Ritual panel, and hosts the Mentor hint panel; for `LIVE_SANDBOX` suspects it calls `runRuwatan()` directly with the adapted `MissionFixture`, so the sandboxed `iframe` with `sandbox="allow-scripts"` (no `allow-same-origin`) and the 1500 ms Execution_Timeout are the Ruwatan_Harness's existing, already-specified behavior (Requirement 4.3, 4.5 are satisfied by reuse, not re-implementation).

## Components and Interfaces

```typescript
// src/lib/summon/types.ts

export type ParsedInputKind = 'repo-url' | 'file-url' | 'raw-snippet' | 'invalid';

export interface ParsedRepoUrl {
  kind: 'repo-url';
  owner: string;
  repo: string;
}

export interface ParsedFileUrl {
  kind: 'file-url';
  owner: string;
  repo: string;
  ref: string;
  path: string;
}

export interface ParsedRawSnippet {
  kind: 'raw-snippet';
  code: string;
}

export interface ParsedInvalid {
  kind: 'invalid';
  reason: 'empty' | 'bad-host' | 'missing-owner-or-repo' | 'oversized';
}

export type ParsedInput = ParsedRepoUrl | ParsedFileUrl | ParsedRawSnippet | ParsedInvalid;

export function parseInput(raw: string): ParsedInput;
export function formatRepoUrl(owner: string, repo: string): string; // used only by the round-trip property test

export type SandboxTag = 'LIVE_SANDBOX' | 'STATIC_RITUAL';

export interface SuspectFile {
  path: string;
  score: number;
  tag: SandboxTag;
  curses: string[];          // curse kinds detected (CurseKind values for JS/TS, heuristic labels otherwise)
  source: string;
}

export interface SummonSuccessResponse {
  suspects: SuspectFile[];        // length 0-3
  truncated: boolean;             // Requirement 2.5
  usedDemoPreset: boolean;
}

export type SummonErrorKind =
  | 'invalid-url'
  | 'oversized-input'
  | 'not-found'
  | 'rate-limited'
  | 'network'
  | 'no-candidates'
  | 'no-curses-found';

export interface SummonErrorResponse {
  error: SummonErrorKind;
  message: string;           // sanitized, no credentials or upstream stack traces (Requirement 10.4)
  resetAt?: string;           // only for 'rate-limited', when GitHub supplies it (Requirement 2.7)
  demoPresetsAvailable: true; // Requirement 5.4
}

export function filterTree(entries: GitTreeEntry[]): GitTreeEntry[];

export interface GitTreeEntry {
  path: string;
  type: 'blob' | 'tree';
  size?: number;
}

export interface ScoredCandidateInput {
  path: string;
  source: string;
}

export function rankCandidates(files: ScoredCandidateInput[]): SuspectFile[];
export function scoreJsLike(source: string): { score: number; curses: string[] };
export function scoreOther(source: string, ext: string): { score: number; curses: string[] };
export function classifySandboxTag(path: string): SandboxTag; // Requirement 3.6, 3.7
```

```typescript
// src/lib/mentor/types.ts

export type CurseKind = 'tuyul' | 'santet' | 'banaspati' | 'genderuwo';
export type HintLevel = 1 | 2 | 3;
export type HintSource = 'llm' | 'fallback';

export interface MentorRequestBody {
  code: string;
  curse: CurseKind;
  hintLevel: HintLevel;
}

export interface MentorSuccessResponse {
  hint: string;
  hintLevel: HintLevel;
  source: HintSource;
}

export interface MentorErrorResponse {
  error: string; // sanitized, no API keys (Requirement 6.2, 10.3)
}

export function getFallbackHint(curse: CurseKind, hintLevel: HintLevel): string;
export function exceedsOverlapThreshold(submittedCode: string, candidateHintText: string): boolean; // Requirement 7.4, 7.5
```

```typescript
// Integration contract with ruwatan-harness (src/lib/ruwatan/types.ts, unchanged by this spec)

export interface MissionFixture {
  missionId: string;
  cwe: string;
  curse: 'tuyul' | 'santet' | 'banaspati' | 'genderuwo';
  language: 'javascript' | 'jquery' | string;
  originalSource: string;
  requiredGuard?: string;
  benignCases: BenignCase[];
  exploitPayloads: ExploitPayload[];
  referencePatch: string;
}

export function runRuwatan(fixture: MissionFixture, learnerCode: string): Promise<RunRuwatanResult>;

// src/lib/summon/toMissionFixture.ts
export function toMissionFixture(suspect: SuspectFile): MissionFixture;
```

- `toMissionFixture` sets `missionId` to a deterministic slug derived from the suspect's path, `curse` to the first entry of `suspect.curses` recognized as a `CurseKind` (Tuyul/Santet/Banaspati/Genderuwo), `language` to `'javascript'` (TS/JS) or `'jquery'` (detected by a `jQuery(` / `$(` usage heuristic already available from the scorer), `originalSource` to `suspect.source`, and `benignCases`/`exploitPayloads`/`referencePatch` to a minimal, generic single-case fixture appropriate for an *imported* file (Summon Mode does not author a bespoke mission for arbitrary GitHub code; it reuses Gate 2's AST sink check, which calls the same `scan()` the Summon_Service already used to score the file, so Gate 2 for a Summon-sourced fixture is effectively "does the curse still show up in `scan()`"). Because `runRuwatan()` is entirely client-side and the `MissionFixture` for a `LIVE_SANDBOX` suspect never leaves the browser, handing a GitHub-sourced file to it does not violate the Zero Server RCE Rule.
- When `suspect.curses` contains no recognizable `CurseKind` (a JS/TS file flagged only by a non-curse heuristic, or empty), the Summon_UI skips the Ruwatan handoff and shows the file in a read-only "inspect only" panel instead of a `[ PERFORM RUWATAN ]` control; this keeps `toMissionFixture`'s precondition (a valid `curse`) always satisfiable by its caller.
- `STATIC_RITUAL` suspects never call `toMissionFixture` or `runRuwatan`; the Summon_UI routes them to the static analysis panel (AST/pattern output already computed by `scoreOther`, plus an `/api/mentor` audit) per Requirement 4.4.

### GitHub REST API usage

- Tree: `GET https://api.github.com/repos/{owner}/{repo}/git/trees/HEAD?recursive=1` (Requirement 2.1).
- File content (candidate scoring and File_URL mode): `GET https://api.github.com/repos/{owner}/{repo}/contents/{path}?ref={ref}`, decoding the `base64`-encoded `content` field; `ref` defaults to `HEAD` for Repo_URL mode and to the parsed `ref` for File_URL mode.
- Every `{owner}`, `{repo}`, and `{path}` segment is validated (owner/repo against `^[A-Za-z0-9_.-]+$`, Requirement 10.1) and percent-encoded with `encodeURIComponent` per segment (Requirement 10.2) before being joined into the request URL; the client never interpolates a raw, unencoded user-controlled path segment.

## Data Models

```typescript
// Internal to GitHub_Client, not part of the public API surface

interface GitHubTreeResponse {
  sha: string;
  tree: GitTreeEntry[];
  truncated: boolean;
}

interface GitHubContentResponse {
  path: string;
  size: number;
  content: string;       // base64
  encoding: 'base64';
}

interface DemoPreset {
  id: 'preset-a' | 'preset-b';
  label: string;
  tree: GitTreeEntry[];
  files: Record<string, string>; // path -> source text
}
```

`DemoPreset` is the only persisted/bundled data model; `GitHubTreeResponse` and `GitHubContentResponse` are transient shapes used solely inside `GitHub_Client` and are never returned to the Summon_UI directly (the UI only ever sees `SummonSuccessResponse` / `SummonErrorResponse`).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Redundancy Reflection Notes

Before finalizing the list below, properties identified in prework were consolidated:
- 1.1 and 1.7 share one generator (valid owner/repo pairs); the round-trip property (1.7) subsumes the simple "classifies as repo-url" check, so 1.7 is kept standalone and 1.1 is folded into Property 1 (classification) using the same owner/repo generator plus trailing-slash/`.git` variants.
- 1.2 and 1.3 and 1.5 are complementary branches of one classification function; combined into Property 1 (classification correctness across all four `ParsedInput` variants) rather than four separate properties.
- 2.3, 2.4, 2.9, and 2.10 all describe the same `filterTree` function; consolidated into Property 3 (subset + no-excluded-path invariant) and Property 4 (idempotence), since the "retain only correctly-sized blobs" and "remove every excluded path" statements are two halves of the same invariant and idempotence is a separate, non-redundant algebraic property.
- 3.4 and 3.13 both constrain `rankCandidates`'s output (bounded length, descending order, tie-break, domination over non-returned candidates); combined into Property 6.
- 3.6 and 3.7 are the two branches of `classifySandboxTag`; combined into Property 7.
- 6.2 and 10.3 both state "a secret value never appears in observable output"; combined into Property 11 covering both `LLM_API_KEY` and `GITHUB_TOKEN` with one generator parameterized by which secret and which response channel.
- 7.4 and 7.5 are the same overlap-threshold mechanism viewed from two requirement clauses; combined into Property 13.
- 7.6 and 7.7 are the same hint-sequencing state machine (the enablement state is the observable effect of the sequencing rule); combined into Property 14.
- 8.6 and 8.7 both quantify over the fixed 12-entry Fallback_Hint table rather than generated input; combined into Property 16 as a single table-driven invariant with two clauses.

### Property 1: Input classification covers all branches correctly

For any string that matches `https://github.com/{owner}/{repo}` (with or without a trailing slash or `.git` suffix) where owner and repo match `^[A-Za-z0-9_.-]+$`, `parseInput` SHALL return `{ kind: 'repo-url', owner, repo }` with the exact owner/repo extracted. For any string containing `/blob/{ref}/{path}` under a `github.com` host with a non-empty owner and repo, `parseInput` SHALL return `{ kind: 'file-url', owner, repo, ref, path }`. For any non-empty, non-whitespace-only string that is not a URL, `parseInput` SHALL return `{ kind: 'raw-snippet', code }`. For any URL whose host is not `github.com`, or any `github.com` URL missing an owner or repo segment, `parseInput` SHALL return `{ kind: 'invalid', reason: 'bad-host' | 'missing-owner-or-repo' }`.

**Validates: Requirements 1.1, 1.2, 1.3, 1.5**

### Property 2: Repo URL round-trip

For any owner and repo string matching `^[A-Za-z0-9_.-]+$`, parsing the result of `formatRepoUrl(owner, repo)` with `parseInput` SHALL return `{ kind: 'repo-url', owner, repo }` identical to the original inputs.

**Validates: Requirements 1.7**

### Property 3: Tree_Filter output is a valid, excluded-path-free subset

For any generated list of `GitTreeEntry` values (mixing excluded paths, out-of-range blob sizes, and valid candidates), every entry in `filterTree(entries)` SHALL also appear in `entries`, no entry in the output SHALL be an `Excluded_Path`, and every output blob's `size` SHALL be between 1 and 200000 inclusive.

**Validates: Requirements 2.3, 2.4, 2.10**

### Property 4: Tree_Filter is idempotent

For any generated list of `GitTreeEntry` values, `filterTree(filterTree(entries))` SHALL deep-equal `filterTree(entries)`.

**Validates: Requirements 2.9**

### Property 5: JS-like and heuristic scores reflect detected curses

For any generated JS/TS source string, `scoreJsLike(source).score` SHALL be greater than 0 if and only if `scan(source).findings` is non-empty, and `scoreJsLike(source).curses` SHALL equal the distinct `curse` values from those findings. For any generated PHP/Python-like source string, `scoreOther(source, ext).score` SHALL be greater than 0 if and only if the source contains at least one dangerous pattern from the Requirement 3.3 heuristic table for that extension.

**Validates: Requirements 3.2, 3.3**

### Property 6: Ranking bound, order, and dominance

For any generated list of scored candidates, `rankCandidates` SHALL return at most 3 entries, SHALL order them by strictly non-increasing `score` with ties broken by ascending `path`, and every returned entry's `score` SHALL be greater than or equal to the `score` of every candidate not returned.

**Validates: Requirements 3.4, 3.13**

### Property 7: Sandbox tag classification is a total, correct function of extension

For any file path, `classifySandboxTag(path)` SHALL return `'LIVE_SANDBOX'` if and only if the path's extension is one of `.js, .jsx, .ts, .tsx, .mjs, .cjs`, or the source is detected as using jQuery, and SHALL return `'STATIC_RITUAL'` for every other extension.

**Validates: Requirements 3.6, 3.7**

### Property 8: Suspect_File shape completeness

For any generated candidate that is ranked into the Top 3, the resulting `SuspectFile` SHALL have a non-empty `path`, a numeric `score`, a `tag` in `{LIVE_SANDBOX, STATIC_RITUAL}`, a `curses` array (possibly empty), and `source` equal to the original candidate's source text.

**Validates: Requirements 3.5**

### Property 9: Raw snippet scoring and tagging

For any generated Raw_Snippet, scoring it SHALL use `scoreJsLike` when it parses successfully as JavaScript or TypeScript and tag it `LIVE_SANDBOX`, and SHALL use `scoreOther` and tag it `STATIC_RITUAL` otherwise.

**Validates: Requirements 3.9**

### Property 10: Demo_Preset ranking is deterministic

For either bundled `DemoPreset`, running the full scoring-and-ranking pipeline on its `tree`/`files` twice in succession SHALL produce two `SuspectFile[]` results that are deeply equal in content and order.

**Validates: Requirements 5.5**

### Property 11: Secrets never leak into observable output

For any generated request/response cycle (success or error) through `/api/summon` or `/api/mentor`, when `GITHUB_TOKEN` and `LLM_API_KEY` are set to generated random values, neither value SHALL appear as a substring of the response body, response headers, or any string passed to the server logger.

**Validates: Requirements 6.2, 10.3**

### Property 12: Mentor request validation

For any generated request body, `/api/mentor` SHALL respond with HTTP 400 if and only if the body is malformed JSON, is missing `code`, has `curse` outside `{tuyul, santet, banaspati, genderuwo}`, or has `hintLevel` outside `{1, 2, 3}`.

**Validates: Requirements 6.3**

### Property 13: Near-complete patch responses are discarded at every hint level

For any generated submitted code and any generated candidate hint text, `exceedsOverlapThreshold(submittedCode, candidateHintText)` SHALL return `true` if and only if the candidate text contains a code block reproducing more than 80 percent of the submitted code's lines with the vulnerable construct absent; when it returns `true`, the Mentor_API SHALL substitute the Fallback_Hint for that curse and hint level instead of the discarded candidate, and this SHALL hold at hint level 1 in particular (no complete patched version is ever returned at level 1).

**Validates: Requirements 7.4, 7.5**

### Property 14: Hint ladder sequencing is enforced for any request sequence

For any generated sequence of `(suspectFile, hintLevel)` requests within one session, whenever a request for level N (N > 1) occurs before level N-1 has been shown for that same Suspect_File, the Summon_UI SHALL first request and display level N-1, and the "next hint" control SHALL be enabled for a given level only after that level's hint has been displayed.

**Validates: Requirements 7.6, 7.7**

### Property 15: Fallback_Hint determinism

For any `(curse, hintLevel)` pair, calling `getFallbackHint(curse, hintLevel)` twice SHALL return identical text both times, and this SHALL also hold for the full response from `/api/mentor` when `LLM_API_KEY`/`LLM_BASE_URL` are unset or the LLM_Endpoint fails, across any number of repeated non-2xx status codes or empty completions returned by a mocked endpoint.

**Validates: Requirements 8.3, 8.4**

### Property 16: Fallback_Hint corpus content invariants

For every one of the 12 entries in the Fallback_Hint table, when the level is 1 or 2 the text SHALL NOT contain a complete patched version of a mission file (approximated by the same overlap check used in Property 13, run against each curse's reference vulnerable fixture), and when the level is 3 the text SHALL contain the documented safe-pattern token for that curse kind (`.text()` for tuyul/jQuery, `JSON.parse()`/safe-parse for santet, a parameterized-query phrase for banaspati, `Object.hasOwn`/`hasOwnProperty` for genderuwo).

**Validates: Requirements 8.6, 8.7**

### Property 17: Error and Empty states preserve the last submission

For any generated input string (including empty, whitespace-only, and oversized strings), after the Summon_UI transitions to an Error or Empty state in response to submitting it, the input field's value SHALL still equal the originally submitted string.

**Validates: Requirements 9.4**

### Property 18: GitHub request targeting and owner/repo validation

For any generated owner and repo string, `GitHub_Client` SHALL accept it and construct a request whose host is exactly `api.github.com` if and only if both strings match `^[A-Za-z0-9_.-]+$`; for any string not matching that pattern, the client SHALL reject it before issuing a network request.

**Validates: Requirements 10.1**

### Property 19: Path segment encoding round-trips

For any generated path containing reserved or special URL characters (spaces, `#`, `?`, `%`, non-ASCII characters, slashes within a single logical segment), percent-decoding each segment of the constructed GitHub request URL SHALL recover the original path segment exactly.

**Validates: Requirements 10.2**

### Property 20: Upstream error sanitization

For any generated raw upstream error string containing a fake bearer token, a fake API key pattern, or a multi-line stack trace, the sanitized `SummonErrorResponse.message` / `MentorErrorResponse.error` produced from it SHALL NOT contain the token/key substring and SHALL NOT contain more than one line of text.

**Validates: Requirements 10.4**

## Error Handling

- **Invalid input (1.4, 1.5, 1.6)**: `parseInput` runs client-side before any request is sent, so empty/whitespace input, bad-host URLs, and oversized Raw_Snippets are caught immediately and rendered as Empty/Error states without a round trip; the same checks are re-run server-side in `Summon_Service` as a trust boundary, since the client check is a UX convenience, not a security control.
- **GitHub 404**: mapped to `{ error: 'not-found', message: 'Repository is missing or private.' }` (Requirement 2.6).
- **GitHub 403/429 exhausted**: mapped to `{ error: 'rate-limited', message: '...', resetAt }` using the `X-RateLimit-Reset` header when present, always with `demoPresetsAvailable: true` (Requirement 2.7, 5.4).
- **Network failure / 10 s timeout**: `GitHub_Client` uses `AbortController` with a 10 s timer; both a thrown network error and an aborted request map to `{ error: 'network', ... }` (Requirement 2.8).
- **Tree truncated**: not an error; `SummonSuccessResponse.truncated` is set `true` and the Summon_UI shows a non-blocking notice (Requirement 2.5).
- **No candidates after filtering / all scores zero**: these are success responses with `suspects: []`; the Summon_UI distinguishes "no scannable source" (empty filtered tree) from "no curses found" (candidates existed, all scored zero) using `SummonErrorKind` values `no-candidates` and `no-curses-found` returned alongside an otherwise-200 body, per Requirement 3.10/3.11.
- **Parse warning from `scan()` on one candidate**: caught inside the per-file scoring loop; that file's score becomes 0 and the loop continues over remaining candidates (Requirement 3.12), matching the `ast-curse-scanner` design's own guarantee that `scan()` never throws.
- **Mentor_API validation failure**: HTTP 400 with a field-specific message (Requirement 6.3); oversized code is checked first and short-circuits with HTTP 413 (Requirement 6.4).
- **LLM_Endpoint unavailable, slow, or low-quality**: unset/empty `LLM_API_KEY`/`LLM_BASE_URL`, a non-2xx status, an empty completion, no response within 8 s, or a discarded near-complete-patch response (Property 13) all funnel into the same `getFallbackHint(curse, hintLevel)` call with `source: 'fallback'` (Requirement 8.2, 8.3, 7.5).
- **Secret leakage**: both `GITHUB_TOKEN` and `LLM_API_KEY` are read only inside `githubClient.ts`/`mentorService.ts` via `process.env`, never passed into any object serialized to the client or logged; `sanitizeUpstreamError()` strips bearer-token-shaped and stack-trace-shaped substrings before any upstream error text is included in a response (Requirement 6.2, 10.3, 10.4).
- **Rendering fetched/submitted content**: the Summon_UI renders `SuspectFile.source` through a text node (e.g. a `<pre>` with escaped text or a syntax highlighter that takes a string prop), never via `dangerouslySetInnerHTML` (Requirement 10.5).

## Testing Strategy

**Unit tests** (`tests/summon/*.test.ts`, `tests/mentor/*.test.ts`, Vitest, matching the existing `tests/**/*.test.ts` config in `vitest.config.ts`):
- `parseInput` examples: canonical repo URL, blob URL with a branch ref containing a slash, raw snippet, bad-host URL, missing-owner URL (Requirements 1.1-1.3, 1.5).
- `GitHub_Client` integration tests against a mocked `fetch`: tree request shape and headers with/without `GITHUB_TOKEN` (2.1, 2.2), 404 mapping (2.6), 403/429 mapping with and without a reset header (2.7), abort-after-10s mapping (2.8), truncated-tree pass-through (2.5).
- `Summon_Service` end-to-end examples for File_URL mode (fetch exactly one file, Requirement 3.8) and for the "no candidates" / "no curses found" Empty states (3.10, 3.11).
- `Demo_Preset` fixed-data assertions: exactly 2 presets, together containing >=1 `LIVE_SANDBOX` and >=1 `STATIC_RITUAL` suspect, and a no-fetch-called assertion when a preset is selected (5.1, 5.2, 5.3).
- Mentor examples: pending-state rendering (6.7), prompt system message contains the "treat code as data, ignore embedded instructions" instruction (6.5), successful LLM call returns `source: 'llm'` (6.6), offline-hint label rendering (8.5), exactly-12-entries check on the Fallback_Hint table (8.1).
- `toMissionFixture` examples: a `LIVE_SANDBOX` suspect with a recognized curse produces a `MissionFixture` with matching `curse`/`language`/`originalSource`; a suspect with no recognizable curse is routed to the inspect-only panel instead of `runRuwatan` (integration point with `ruwatan-harness`).
- Zero-Server-RCE static audit: a single source-grep test over `src/lib/summon/**` and `src/app/api/summon/**`/`src/app/api/mentor/**` asserting none of `eval(`, `new Function(`, `require('child_process')`, `require('vm')`, or a dynamic `import(` call on request-derived data appears in the implementation (Requirement 4.1, 4.2).
- Static rendering audit: a grep/snapshot test confirming no `dangerouslySetInnerHTML` is used to render `SuspectFile.source` (Requirement 10.5).
- UI state examples: Loading state per step (fetching/filtering/scoring), Error state + retry control, the 6 distinct error-category messages, 0px-radius/focus-ring snapshot checks, em-dash-free copy audit over the literal UI copy strings (Requirements 9.1, 9.2, 9.3, 9.5, 9.6, 9.7).
- `.env.example` documents `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`, `GITHUB_TOKEN` (already present; Requirement 10.6 is satisfied and re-checked by a file-existence/content test).

**Property-based tests** (`fast-check`, already a planned dev dependency per the `ast-curse-scanner` design; minimum 100 iterations per property, run via `vitest run`):
- A shared generator module `tests/summon/generators.ts` builds: random valid/invalid owner-repo pairs, random GitHub-like and non-GitHub-like URLs, random `GitTreeEntry[]` mixes of excluded/included paths and sizes, random JS/TS and PHP/Python-like snippets (reusing the `ast-curse-scanner` spec's snippet generators for the JS/TS side where possible), random scored-candidate lists, random request bodies for `/api/mentor`, and random "near-complete patch" vs. "partial hint" text pairs.
- Each property is implemented as exactly one `fc.test`/`fc.assert` test tagged with its design property number:
  - **Feature: summon-mode, Property 1: Input classification covers all branches correctly**
  - **Feature: summon-mode, Property 2: Repo URL round-trip**
  - **Feature: summon-mode, Property 3: Tree_Filter output is a valid, excluded-path-free subset**
  - **Feature: summon-mode, Property 4: Tree_Filter is idempotent**
  - **Feature: summon-mode, Property 5: JS-like and heuristic scores reflect detected curses**
  - **Feature: summon-mode, Property 6: Ranking bound, order, and dominance**
  - **Feature: summon-mode, Property 7: Sandbox tag classification is a total, correct function of extension**
  - **Feature: summon-mode, Property 8: Suspect_File shape completeness**
  - **Feature: summon-mode, Property 9: Raw snippet scoring and tagging**
  - **Feature: summon-mode, Property 10: Demo_Preset ranking is deterministic**
  - **Feature: summon-mode, Property 11: Secrets never leak into observable output**
  - **Feature: summon-mode, Property 12: Mentor request validation**
  - **Feature: summon-mode, Property 13: Near-complete patch responses are discarded at every hint level**
  - **Feature: summon-mode, Property 14: Hint ladder sequencing is enforced for any request sequence**
  - **Feature: summon-mode, Property 15: Fallback_Hint determinism**
  - **Feature: summon-mode, Property 16: Fallback_Hint corpus content invariants**
  - **Feature: summon-mode, Property 17: Error and Empty states preserve the last submission**
  - **Feature: summon-mode, Property 18: GitHub request targeting and owner/repo validation**
  - **Feature: summon-mode, Property 19: Path segment encoding round-trips**
  - **Feature: summon-mode, Property 20: Upstream error sanitization**
- Property 5 reuses `scan()` directly (imported from the `ast-curse-scanner` module) rather than re-implementing curse detection, keeping the two specs' test suites consistent with each other by construction.
- Property 10 iterates only the 2 fixed `DemoPreset` values (not randomly generated), but is still a universal ("for all demo presets") statement, consistent with how Property 16 iterates the fixed 12-entry Fallback_Hint table rather than a random generator - both are genuine properties over small, fully-enumerable domains.
- Property 11 and Property 20 use a mocked `fetch` for the LLM/GitHub calls so no real network egress or real secret values are involved; the "secret" is a generated random string assigned to `process.env.GITHUB_TOKEN`/`LLM_API_KEY` for the duration of the test only.
- Property 13's generator produces a submitted-code string and derives three candidate response variants per iteration (a verbatim copy with the vulnerable line deleted, a partial unrelated hint, and a copy with >80% line overlap but the vulnerability intact) to exercise both the true and false branches of the overlap check.

**Dual-gate anti-cheat note**: Summon Mode itself does not define new mission fixtures with bespoke benign/exploit cases; it adapts arbitrary GitHub-sourced files into a `MissionFixture` and defers all Gate 1/Gate 2 execution to the already-tested `ruwatan-harness` spec. The one Summon-specific anti-cheat surface is the Mentor hint ladder's overlap check (Property 13), which is this spec's analogue of Gate 2's "don't accept a cosmetic or complete-giveaway response."
