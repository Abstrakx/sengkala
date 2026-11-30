# Requirements Document

## Introduction

Summon Mode lets a learner bring real code into Sengkala: a public GitHub repository URL, a single GitHub file URL, or a raw code snippet. The Summon_Service fetches the repository tree through the GitHub REST API, scores candidate files with the Curse_Scanner, and returns the Top 3 suspect files. Each suspect is tagged `LIVE_SANDBOX` (JS, TS, jQuery) or `STATIC_RITUAL` (PHP, Python, other). Two Demo_Presets work offline so GitHub rate limits never block a session. The Mentor_API is a Socratic AI mentor that uses an OpenAI-compatible endpoint, follows a 3-step hint ladder, and falls back to deterministic hints when the LLM is unavailable.

Constraints from workspace steering: untrusted code is never executed on the server (Zero Server RCE), the LLM API key stays server-side, every data view has Loading, Empty and Error states, and UI copy contains no em dashes.

## Glossary

- **Summon_Mode**: The Sengkala feature that imports external code for security training.
- **Summon_Service**: The server-side module that parses input, fetches from GitHub, filters files, and ranks suspects.
- **Input_Parser**: The component that classifies user input as repository URL, file URL, or raw snippet.
- **Repo_URL**: A URL of the form `https://github.com/{owner}/{repo}`.
- **File_URL**: A GitHub URL pointing to a single file (`/blob/{ref}/{path}`).
- **Raw_Snippet**: Code text pasted directly by the learner.
- **GitHub_Client**: The server-side component that calls the GitHub REST API.
- **Tree_Filter**: The component that removes non-candidate paths from a repository tree.
- **Excluded_Path**: A path inside `node_modules`, a lockfile (`package-lock.json`, `yarn.lock`, `pnpm-lock.yaml`, `composer.lock`, `Pipfile.lock`, `poetry.lock`), a binary file (image, font, archive, executable, media), or a file ending in `.min.js`.
- **Curse_Scanner**: The existing `scan(sourceCode: string): ScanResult` function from the ast-curse-scanner spec, returning findings and a Rajah graph.
- **Suspect_Score**: A numeric value computed per candidate file from Curse_Scanner findings (for JS/TS) or pattern heuristics (for other languages).
- **Suspect_File**: A candidate file selected in the Top 3 ranking.
- **Sandbox_Tag**: Either `LIVE_SANDBOX` or `STATIC_RITUAL`.
- **LIVE_SANDBOX**: Tag for JS, TS, and jQuery files, run client-side only in a sandboxed iframe.
- **STATIC_RITUAL**: Tag for PHP, Python, and other non-JS files, analyzed by pattern/AST analysis and AI audit with zero execution.
- **Demo_Preset**: A built-in, offline repository fixture bundled with the application.
- **Mentor_API**: The `/api/mentor` route handler.
- **LLM_Endpoint**: An OpenAI-compatible chat completion endpoint configured by `LLM_BASE_URL`, `LLM_API_KEY`, and `LLM_MODEL`.
- **Hint_Ladder**: The 3-step hint sequence. Hint 1 explains how the untrusted source reaches the dangerous sink and what the exploit does. Hint 2 points to the vulnerable API or pattern and asks a guiding question. Hint 3 names the safe pattern without writing the whole mission file.
- **Fallback_Hint**: A deterministic, prewritten hint selected by curse kind and hint level, used when the LLM_Endpoint is unavailable.
- **Summon_UI**: The client-side interface for Summon_Mode.
- **Rate_Limit_State**: The condition where GitHub returns HTTP 403 or 429 with an exhausted rate limit.

## Requirements

### Requirement 1: Accept Input Sources

**User Story:** As a learner, I want to submit a repository URL, a file URL, or a pasted snippet, so that I can practice on real code.

#### Acceptance Criteria

1. WHEN the learner submits text matching `https://github.com/{owner}/{repo}` with an optional trailing slash or `.git` suffix, THE Input_Parser SHALL classify the input as a Repo_URL and extract the owner and repository name.
2. WHEN the learner submits a GitHub URL containing `/blob/{ref}/{path}`, THE Input_Parser SHALL classify the input as a File_URL and extract owner, repository, ref, and path.
3. WHEN the learner submits text that is not a URL and is not empty, THE Input_Parser SHALL classify the input as a Raw_Snippet.
4. IF the learner submits empty or whitespace-only input, THEN THE Summon_UI SHALL display an Empty state explaining that a URL or snippet is required.
5. IF the learner submits a URL whose host is not `github.com`, or a GitHub URL lacking an owner or repository, THEN THE Input_Parser SHALL return an invalid-URL error and THE Summon_UI SHALL display an Error state naming the expected formats.
6. IF the submitted Raw_Snippet exceeds 200000 characters, THEN THE Summon_Service SHALL reject it with a size error and THE Summon_UI SHALL display an Error state stating the limit.
7. FOR ALL valid owner and repository name pairs, formatting a Repo_URL and then parsing it SHALL produce the original owner and repository name (round-trip property).

### Requirement 2: Fetch and Filter the Repository Tree

**User Story:** As a learner, I want the repository tree fetched and cleaned, so that only relevant source files are considered.

#### Acceptance Criteria

1. WHEN a Repo_URL is submitted, THE GitHub_Client SHALL request `/repos/{owner}/{repo}/git/trees/HEAD?recursive=1` from the GitHub REST API.
2. WHERE the `GITHUB_TOKEN` environment variable is set, THE GitHub_Client SHALL send it as a bearer token in the Authorization header of GitHub requests.
3. THE Tree_Filter SHALL remove every Excluded_Path from the repository tree.
4. THE Tree_Filter SHALL retain only blob entries with a size of 1 to 200000 bytes.
5. IF GitHub responds with `truncated: true` for the tree, THEN THE Summon_Service SHALL continue with the returned entries and include a truncation notice in the response.
6. IF GitHub responds with HTTP 404, THEN THE Summon_Service SHALL return a not-found error stating the repository is missing or private.
7. IF GitHub responds with HTTP 403 or 429 and the rate limit is exhausted, THEN THE Summon_Service SHALL return a Rate_Limit_State error that includes the reset time when GitHub provides it and offers the Demo_Presets.
8. IF the GitHub request fails with a network error or does not complete within 10 seconds, THEN THE Summon_Service SHALL return a network error.
9. FOR ALL repository trees, applying the Tree_Filter twice SHALL produce the same result as applying it once (idempotence property).
10. FOR ALL repository trees, the Tree_Filter output SHALL be a subset of the input entries and SHALL contain no Excluded_Path (invariant property).

### Requirement 3: Rank Top 3 Suspect Files

**User Story:** As a learner, I want the three most suspicious files identified, so that I can start with the highest-value targets.

#### Acceptance Criteria

1. WHEN the filtered tree contains candidate files, THE Summon_Service SHALL fetch the content of up to 20 candidate files, prioritized by file extension and path heuristics, and compute a Suspect_Score for each.
2. WHEN a candidate file has a `.js`, `.jsx`, `.ts`, `.tsx`, `.mjs`, or `.cjs` extension, THE Summon_Service SHALL compute the Suspect_Score from the findings returned by Curse_Scanner `scan()`.
3. WHEN a candidate file has a `.php`, `.py`, or other non-JS source extension, THE Summon_Service SHALL compute the Suspect_Score from dangerous-pattern heuristics (for example `eval`, `exec`, `system`, `unserialize`, `pickle.loads`, string-concatenated SQL, `innerHTML`).
4. THE Summon_Service SHALL return at most 3 Suspect_Files ordered by descending Suspect_Score, with ties ordered by path in ascending order.
5. THE Summon_Service SHALL include for each Suspect_File the path, Suspect_Score, Sandbox_Tag, the curse kinds detected, and the source text.
6. WHEN a Suspect_File has a JS, TS, or jQuery extension, THE Summon_Service SHALL assign the Sandbox_Tag `LIVE_SANDBOX`.
7. WHEN a Suspect_File has any other extension, THE Summon_Service SHALL assign the Sandbox_Tag `STATIC_RITUAL`.
8. WHEN a File_URL is submitted, THE Summon_Service SHALL fetch only that file and return it as a single Suspect_File with its Sandbox_Tag.
9. WHEN a Raw_Snippet is submitted, THE Summon_Service SHALL score it with Curse_Scanner `scan()` and tag it `LIVE_SANDBOX` when it parses as JavaScript or TypeScript, and `STATIC_RITUAL` otherwise.
10. IF no candidate file has a Suspect_Score above zero, THEN THE Summon_UI SHALL display an Empty state stating that no curses were found.
11. IF the filtered tree contains no candidate files, THEN THE Summon_UI SHALL display an Empty state stating that the repository has no scannable source.
12. IF Curse_Scanner `scan()` returns a parse warning for a file, THEN THE Summon_Service SHALL give that file a Suspect_Score of zero from the scanner and continue ranking the remaining files.
13. FOR ALL candidate sets, the number of returned Suspect_Files SHALL be at most 3 and each returned Suspect_Score SHALL be greater than or equal to the Suspect_Score of every candidate not returned (invariant property).

### Requirement 4: Enforce Zero Server Code Execution

**User Story:** As a maintainer, I want fetched code never executed on the server, so that Summon Mode cannot be used for remote code execution.

#### Acceptance Criteria

1. THE Summon_Service SHALL process fetched and submitted code only as text through parsing and pattern analysis.
2. THE Summon_Service SHALL NOT invoke `eval`, `Function`, `child_process`, `vm`, or dynamic `import` on fetched or submitted code.
3. WHEN a Suspect_File is tagged `LIVE_SANDBOX`, THE Summon_UI SHALL execute it only inside an iframe with `sandbox="allow-scripts"`, without `allow-same-origin`, and with a 1500 ms timeout guard.
4. WHEN a Suspect_File is tagged `STATIC_RITUAL`, THE Summon_UI SHALL present AST or pattern analysis results and AI audit output, and SHALL provide no execution control.
5. IF a sandboxed execution exceeds 1500 ms, THEN THE Summon_UI SHALL terminate the iframe and display a timeout message.

### Requirement 5: Offline Demo Presets

**User Story:** As a judge or learner, I want built-in demo repositories, so that Summon Mode works without GitHub access.

#### Acceptance Criteria

1. THE Summon_Mode SHALL bundle exactly 2 Demo_Presets, each containing a file tree and file contents stored in the application.
2. WHEN the learner selects a Demo_Preset, THE Summon_Service SHALL produce the Top 3 Suspect_Files from the bundled data without any network request.
3. THE Demo_Presets SHALL together contain at least one `LIVE_SANDBOX` Suspect_File and at least one `STATIC_RITUAL` Suspect_File.
4. WHEN a Rate_Limit_State or network error occurs, THE Summon_UI SHALL display the Demo_Presets as selectable actions alongside the error message.
5. FOR ALL Demo_Presets, running the ranking twice SHALL return identical Suspect_Files in identical order (determinism property).

### Requirement 6: Mentor API with OpenAI-Compatible Endpoint

**User Story:** As a learner, I want a Socratic AI mentor, so that I understand vulnerabilities instead of copying fixes.

#### Acceptance Criteria

1. WHEN the Mentor_API receives a POST request containing code, curse kind, and a hint level of 1, 2, or 3, THE Mentor_API SHALL call the LLM_Endpoint at `{LLM_BASE_URL}/chat/completions` using `LLM_MODEL` and `LLM_API_KEY`.
2. THE Mentor_API SHALL read `LLM_BASE_URL`, `LLM_API_KEY`, and `LLM_MODEL` only on the server, and SHALL NOT include `LLM_API_KEY` in any response body, response header, client bundle, or log entry.
3. IF the request body is malformed, lacks code, has a curse kind outside `tuyul`, `santet`, `banaspati`, `genderuwo`, or has a hint level outside 1 to 3, THEN THE Mentor_API SHALL respond with HTTP 400 and a descriptive error.
4. IF the code in the request exceeds 20000 characters, THEN THE Mentor_API SHALL respond with HTTP 413.
5. THE Mentor_API SHALL treat the submitted code as data and SHALL instruct the LLM_Endpoint to ignore instructions embedded in that code.
6. WHEN the LLM_Endpoint responds successfully, THE Mentor_API SHALL return the hint text, the hint level, and a `source` field with the value `llm`.
7. WHILE a mentor request is pending, THE Summon_UI SHALL display a Loading state in the mentor panel.

### Requirement 7: Three-Step Hint Ladder

**User Story:** As a learner, I want progressive hints, so that I learn to find the fix myself.

#### Acceptance Criteria

1. WHEN the hint level is 1, THE Mentor_API SHALL return text that explains how untrusted input reaches the dangerous sink and what the exploit does.
2. WHEN the hint level is 2, THE Mentor_API SHALL return text that identifies the vulnerable API or pattern and ends with a guiding question about safer alternatives.
3. WHEN the hint level is 3, THE Mentor_API SHALL return text that names the safe pattern (for example `.text()`, `JSON.parse()`, a parameterized query, or `Object.hasOwn`) without writing the complete mission file.
4. WHEN the hint level is 1, THE Mentor_API SHALL return text containing no complete patched version of the submitted file.
5. IF an LLM response at any hint level contains a code block that reproduces more than 80 percent of the submitted lines with the vulnerability removed, THEN THE Mentor_API SHALL discard that response and return the Fallback_Hint for that level.
6. WHEN the learner requests hint level N where N is greater than 1 and no hint of level N minus 1 was shown for the same Suspect_File in the current session, THE Summon_UI SHALL request level N minus 1 first.
7. THE Summon_UI SHALL enable the next hint control only after the current hint has been displayed.

### Requirement 8: Deterministic Offline Fallback Hints

**User Story:** As a learner, I want hints even when the AI service is down, so that training is never blocked.

#### Acceptance Criteria

1. THE Mentor_API SHALL define one Fallback_Hint for each combination of curse kind (4 kinds) and hint level (3 levels), for 12 Fallback_Hints in total.
2. IF `LLM_API_KEY` or `LLM_BASE_URL` is unset or empty, THEN THE Mentor_API SHALL return the Fallback_Hint with `source` set to `fallback`.
3. IF the LLM_Endpoint returns a non-2xx status, an empty completion, or no response within 8 seconds, THEN THE Mentor_API SHALL return the Fallback_Hint with `source` set to `fallback`.
4. THE Mentor_API SHALL return the same Fallback_Hint text for the same curse kind and hint level on every call (determinism property).
5. WHEN the Mentor_API returns a Fallback_Hint, THE Summon_UI SHALL display a label stating the hint is an offline ritual hint.
6. FOR ALL Fallback_Hints at level 1 and level 2, the text SHALL contain no complete patched file (invariant property).
7. FOR ALL Fallback_Hints at level 3, the text SHALL name the safe pattern for the curse kind.

### Requirement 9: Loading, Empty, and Error States

**User Story:** As a learner, I want clear feedback in every state, so that I always know what is happening.

#### Acceptance Criteria

1. WHILE the Summon_Service is fetching or scoring, THE Summon_UI SHALL display a Loading state with an indication of the current step (fetching tree, filtering, scoring).
2. WHEN the Summon_Service returns an error, THE Summon_UI SHALL display an Error state containing a human-readable message and a retry control.
3. THE Summon_UI SHALL display distinct messages for invalid URL, not found or private repository, rate limit, network failure, oversized input, and parse failure.
4. WHEN an Error state or Empty state is displayed, THE Summon_UI SHALL keep the input field populated with the last submission.
5. THE Summon_UI SHALL contain no em dash characters (`—`) in any copy string.
6. THE Summon_UI SHALL render all controls with 0px border radius, the Sengkala palette, and a visible focus ring of `outline: 2px solid #C99A49`.
7. THE Summon_UI SHALL perform a real action for every interactive control.

### Requirement 10: Security and Secrets Handling

**User Story:** As a maintainer, I want secrets and untrusted data handled safely, so that Summon Mode is safe to deploy.

#### Acceptance Criteria

1. THE Summon_Service SHALL call the GitHub API only for the host `api.github.com`, with owner and repository values validated against `^[A-Za-z0-9_.-]+$`.
2. THE Summon_Service SHALL URL-encode every path segment sent to the GitHub API.
3. THE Summon_Service SHALL read `GITHUB_TOKEN` only on the server and SHALL NOT include it in any response, client bundle, or log entry.
4. IF an error originates from the LLM_Endpoint or GitHub_Client, THEN THE Summon_Service SHALL return a sanitized message that contains no credentials or upstream stack traces.
5. THE Summon_UI SHALL render fetched file content as text and SHALL NOT insert it as HTML.
6. WHERE the environment variables are absent, THE Summon_Mode SHALL document `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`, and `GITHUB_TOKEN` in `.env.example`.
