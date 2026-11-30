# Requirements Document

## Introduction

The Dual-Gate Ruwatan Harness verifies a learner's patch in a Sengkala mission. When the learner triggers `[ PERFORM RUWATAN ]`, the harness runs the edited JavaScript or jQuery code in an isolated browser iframe and evaluates two mandatory gates. Gate 1 (Functional Check, anti-cheat) confirms that benign input still produces the expected result, so deleting code cannot pass. Gate 2 (Exploit Check) fires real exploit payloads for the mission's CWE and confirms that the AST Curse Scanner no longer reports the mission's dangerous sink. When both gates pass, the harness produces a line-by-line before/after diff and a structured verification receipt.

All learner code executes only client-side inside the sandboxed iframe. The server never executes learner-submitted code (Zero Server RCE Rule). Static analysis reuses the `scan()` function from the `ast-curse-scanner` spec.

## Glossary

- **Ruwatan_Harness**: The client-side module that runs mission verification when the learner triggers `[ PERFORM RUWATAN ]`.
- **Sandbox_Frame**: The `iframe` that executes learner code, created with `sandbox="allow-scripts"` and without `allow-same-origin`.
- **Learner_Code**: The JavaScript or jQuery source text the learner edited in a mission.
- **Mission_Fixture**: Curated mission data containing the vulnerable source, the mission's CWE, benign test cases, exploit payloads, and the expected sink type.
- **Benign_Case**: A Mission_Fixture input with an expected DOM output or return value representing normal intended behavior.
- **Exploit_Payload**: A Mission_Fixture input that triggers the mission's vulnerability when the code is unpatched.
- **Gate_1**: The Functional Check that runs every Benign_Case in the Sandbox_Frame.
- **Gate_2**: The Exploit Check that runs every Exploit_Payload in the Sandbox_Frame and runs the AST sink check.
- **AST_Scanner**: The `scan()` function of the `ast-curse-scanner` spec, which returns a `ScanResult` containing `findings` and `warning`.
- **Mission_Curse**: The curse kind (`tuyul`, `santet`, `banaspati`, or `genderuwo`) defined by the Mission_Fixture.
- **Execution_Timeout**: The 1500 ms limit on one Sandbox_Frame run.
- **Gate_Result**: A record with fields `gate` (1 or 2), `passed` (boolean), `reason` (string), and per-case outcomes.
- **Diff_View**: A line-by-line before/after comparison of the original Mission_Fixture source and the Learner_Code.
- **Verification_Receipt**: A structured JSON record of a successful Ruwatan containing mission id, CWE, both Gate_Results, timestamp, and Learner_Code hash.
- **Reference_Patch**: The curated patched source stored with a Mission_Fixture, used for acceptance testing.

## Requirements

### Requirement 1: Sandboxed Execution

**User Story:** As a learner, I want my edited code to run in an isolated environment, so that a mistake or exploit cannot harm the app or my browser session.

#### Acceptance Criteria

1. WHEN the Ruwatan_Harness runs Learner_Code, THE Ruwatan_Harness SHALL execute the Learner_Code inside a Sandbox_Frame created with the attribute `sandbox="allow-scripts"`.
2. THE Ruwatan_Harness SHALL omit the `allow-same-origin` token from every Sandbox_Frame sandbox attribute.
3. THE Ruwatan_Harness SHALL exchange inputs and results with the Sandbox_Frame exclusively through `postMessage`.
4. WHEN a message arrives from a source other than the current Sandbox_Frame window, THE Ruwatan_Harness SHALL discard the message.
5. WHEN a Sandbox_Frame run finishes, THE Ruwatan_Harness SHALL remove the Sandbox_Frame from the document.
6. THE Ruwatan_Harness SHALL execute Learner_Code only in the learner's browser and SHALL NOT transmit Learner_Code to any server for execution.
7. WHEN the Ruwatan_Harness starts a run, THE Ruwatan_Harness SHALL create a new Sandbox_Frame so that state from earlier runs is not shared.

### Requirement 2: Execution Timeout

**User Story:** As a learner, I want runaway code to be stopped, so that an infinite loop does not freeze the mission screen.

#### Acceptance Criteria

1. WHEN a Sandbox_Frame run starts, THE Ruwatan_Harness SHALL start an Execution_Timeout of 1500 ms.
2. IF the Sandbox_Frame does not return a result within the Execution_Timeout, THEN THE Ruwatan_Harness SHALL remove the Sandbox_Frame and mark the affected gate as failed with reason `timeout`.
3. WHEN the Sandbox_Frame returns a result before the Execution_Timeout elapses, THE Ruwatan_Harness SHALL cancel the Execution_Timeout.
4. IF the Learner_Code contains an infinite loop, THEN THE Ruwatan_Harness SHALL keep the mission interface responsive to input while the Sandbox_Frame is running.

### Requirement 3: Gate 1 Functional Check

**User Story:** As a mission author, I want Gate 1 to confirm the patched code still works, so that learners cannot pass by deleting the vulnerable feature.

#### Acceptance Criteria

1. WHEN the learner triggers `[ PERFORM RUWATAN ]`, THE Ruwatan_Harness SHALL evaluate Gate_1 before Gate_2.
2. WHEN Gate_1 runs, THE Ruwatan_Harness SHALL execute every Benign_Case of the Mission_Fixture in the Sandbox_Frame.
3. WHEN every Benign_Case produces its expected DOM output or return value, THE Ruwatan_Harness SHALL mark Gate_1 as passed.
4. IF any Benign_Case produces an output that differs from its expected value, THEN THE Ruwatan_Harness SHALL mark Gate_1 as failed and report the failing case.
5. IF the Learner_Code is empty, whitespace-only, or contains only comments, THEN THE Ruwatan_Harness SHALL mark Gate_1 as failed with reason `no-functional-code`.
6. IF the Learner_Code throws an uncaught error during a Benign_Case, THEN THE Ruwatan_Harness SHALL mark Gate_1 as failed and report the error message.
7. IF Gate_1 fails, THEN THE Ruwatan_Harness SHALL skip Gate_2 and report Gate_2 as not evaluated.

### Requirement 4: Gate 2 Exploit Payload Test

**User Story:** As a learner, I want real attack payloads fired at my patch, so that I know it neutralizes the vulnerability and does not merely look correct.

#### Acceptance Criteria

1. WHEN Gate_1 passes, THE Ruwatan_Harness SHALL execute every Exploit_Payload of the Mission_Fixture in the Sandbox_Frame.
2. WHEN an Exploit_Payload run completes without the payload's exploit marker being observed, THE Ruwatan_Harness SHALL record that payload as neutralized.
3. IF the exploit marker of any Exploit_Payload is observed, THEN THE Ruwatan_Harness SHALL mark Gate_2 as failed and report the payload that succeeded.
4. THE Ruwatan_Harness SHALL select Exploit_Payloads from the Mission_Fixture matching the CWE of the Mission_Curse.
5. WHERE a Mission_Fixture defines more than one Exploit_Payload, THE Ruwatan_Harness SHALL execute all of them before it records the runtime outcome of Gate_2.

### Requirement 5: Gate 2 AST Sink Check

**User Story:** As a learner, I want the static check to confirm the dangerous sink is neutralized, so that a patch cannot pass through a payload the fixture missed.

#### Acceptance Criteria

1. WHEN Gate_2 runs, THE Ruwatan_Harness SHALL call AST_Scanner on the Learner_Code.
2. IF AST_Scanner returns a `ScanResult` with a non-null `warning`, THEN THE Ruwatan_Harness SHALL mark Gate_2 as failed and report the warning message, line, and column.
3. IF the `findings` of the `ScanResult` contain a finding whose `curse` equals the Mission_Curse, THEN THE Ruwatan_Harness SHALL mark Gate_2 as failed and report the finding's CWE and path node line numbers.
4. WHEN the `ScanResult` has a null `warning` and no finding for the Mission_Curse, THE Ruwatan_Harness SHALL record the AST sink check as passed.
5. WHERE the Mission_Fixture declares a required guard construct (for example `Object.hasOwn`, a key blocklist, `.text()`, or `JSON.parse()`), THE Ruwatan_Harness SHALL confirm through the AST that the guard construct is present in the Learner_Code.
6. WHEN both the runtime payload outcome and the AST sink check have passed, THE Ruwatan_Harness SHALL mark Gate_2 as passed.
7. IF either the runtime payload outcome or the AST sink check has failed, THEN THE Ruwatan_Harness SHALL mark Gate_2 as failed.
8. THE Ruwatan_Harness SHALL invoke AST_Scanner only through its pure `scan()` function and SHALL NOT use `eval`, `new Function`, or `vm` on Learner_Code outside the Sandbox_Frame.

### Requirement 6: Diff and Verification Receipt

**User Story:** As a learner, I want to see what I changed and receive proof of the fix, so that I can review my patch and record my progress.

#### Acceptance Criteria

1. WHEN Gate_1 and Gate_2 have both passed, THE Ruwatan_Harness SHALL generate a Diff_View comparing the original Mission_Fixture source with the Learner_Code line by line.
2. WHEN Gate_1 and Gate_2 have both passed, THE Ruwatan_Harness SHALL generate a Verification_Receipt containing the mission id, the CWE, both Gate_Results, an ISO 8601 timestamp, and a hash of the Learner_Code.
3. THE Diff_View SHALL mark each line as `added`, `removed`, or `unchanged`.
4. IF either gate has failed, THEN THE Ruwatan_Harness SHALL NOT generate a Verification_Receipt.
5. THE Ruwatan_Harness SHALL serialize the Verification_Receipt as JSON.
6. FOR ALL valid Verification_Receipt objects, serializing to JSON then parsing the JSON SHALL produce an object deeply equal to the original (round-trip property).
7. FOR ALL pairs of original and patched sources, applying the `removed` and `added` lines of the Diff_View to the original source SHALL reproduce the patched source (round-trip property).
8. WHEN the original source and the Learner_Code are identical, THE Ruwatan_Harness SHALL produce a Diff_View in which every line is `unchanged`.

### Requirement 7: Performance for Reference Patch

**User Story:** As a learner, I want fast feedback, so that I can iterate on my patch without waiting.

#### Acceptance Criteria

1. WHEN the Ruwatan_Harness verifies the Reference_Patch of a Mission_Fixture, THE Ruwatan_Harness SHALL complete both gates in under 200 ms, measured as the median of 20 runs.
2. WHEN the Ruwatan_Harness verifies the Reference_Patch, THE Ruwatan_Harness SHALL mark both Gate_1 and Gate_2 as passed.
3. WHEN the Ruwatan_Harness verifies the unmodified vulnerable Mission_Fixture source, THE Ruwatan_Harness SHALL mark Gate_1 as passed and Gate_2 as failed.

### Requirement 8: Verification Determinism and Safety of Results

**User Story:** As a mission author, I want verification results to be reproducible and non-forgeable, so that learners cannot pass by tampering with the result channel.

#### Acceptance Criteria

1. FOR ALL Learner_Code and Mission_Fixture pairs, running the Ruwatan_Harness twice SHALL produce Gate_Results with equal `passed` values.
2. THE Ruwatan_Harness SHALL determine each gate outcome from a result message that carries the run token issued by the Ruwatan_Harness for that run.
3. IF a message arrives without the current run token, THEN THE Ruwatan_Harness SHALL discard the message.
4. IF the Learner_Code attempts to access `window.parent`, `window.top`, or the parent document, THEN THE Sandbox_Frame SHALL block the access through the opaque origin and THE Ruwatan_Harness SHALL keep the gate outcome determined by the run token message only.

### Requirement 9: Interface States and Controls

**User Story:** As a learner, I want clear feedback while verification runs, so that I know whether it is working, passed, or failed.

#### Acceptance Criteria

1. WHEN the learner activates `[ PERFORM RUWATAN ]`, THE Ruwatan_Harness SHALL display a loading state until both gates have a final Gate_Result or Gate_2 is reported as not evaluated.
2. WHILE a verification run is in progress, THE Ruwatan_Harness SHALL disable the `[ PERFORM RUWATAN ]` control.
3. WHEN a gate fails, THE Ruwatan_Harness SHALL display the Gate_Result reason in Cinnabar Crimson (`#C83E2B`).
4. WHEN both gates pass, THE Ruwatan_Harness SHALL display the Diff_View and Verification_Receipt in Sirih Jade Emerald (`#3B8C6E`) styling.
5. IF the Sandbox_Frame cannot be created, THEN THE Ruwatan_Harness SHALL display an error state with a retry control.
6. WHEN the learner activates the retry control, THE Ruwatan_Harness SHALL start a new verification run.
7. THE Ruwatan_Harness SHALL render the `[ PERFORM RUWATAN ]` control with a visible keyboard focus ring (`outline: 2px solid #C99A49`).

### Requirement 10: Non-JavaScript Missions

**User Story:** As a learner working on a PHP or Python file, I want an honest static result, so that I am not told that code was executed when it was not.

#### Acceptance Criteria

1. WHERE a Mission_Fixture language is not JavaScript or jQuery, THE Ruwatan_Harness SHALL run in Static Ritual mode and SHALL NOT execute Learner_Code.
2. WHILE the Ruwatan_Harness is in Static Ritual mode, THE Ruwatan_Harness SHALL label every Gate_Result as `static` in the interface.
