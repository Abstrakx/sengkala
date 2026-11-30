# Requirements Document

## Introduction

The AST Curse Scanner analyzes JavaScript and TypeScript source code entirely in the browser. It parses the code into an abstract syntax tree (AST), finds taint paths from untrusted sources to dangerous sinks, and maps each finding to a Javanese folklore spirit: Tuyul (CWE-79), Santet (CWE-95), Banaspati (CWE-89) and Genderuwo (CWE-1321). The scanner outputs a Rajah Taint Graph (`RajahGraphData`) that `@xyflow/react` can render. Each node in the graph carries a line number, a kind and a status. Vulnerable mission code produces cursed paths. Patched code produces only cleansed paths.

## Glossary

- **Scanner**: The client-side module that parses source code, detects taint paths and builds the Rajah Taint Graph.
- **Parser**: The component of the Scanner that uses `@babel/parser` to turn source code into an AST.
- **Traverser**: The component of the Scanner that uses `@babel/traverse` to walk the AST and detect taint paths.
- **Graph_Builder**: The component of the Scanner that converts detected taint paths into `RajahGraphData`.
- **Source_Code**: The JavaScript or TypeScript text submitted for scanning.
- **Untrusted_Source**: An expression that carries attacker-controllable data, such as URL parameters, `location.search`, `location.hash`, query strings and user input values.
- **Sink**: A dangerous API that must not receive untrusted or dynamic data.
- **Taint_Path**: An ordered chain of AST locations from an Untrusted_Source, through zero or more transforms, to a Sink.
- **Finding**: One detected Taint_Path together with its spirit and CWE identifier.
- **Tuyul**: The spirit for CWE-79 (cross-site scripting). The Sinks are `.html()`, `innerHTML` and `document.write()`.
- **Santet**: The spirit for CWE-95 (eval injection). The Sinks are `eval()` and `new Function()`.
- **Banaspati**: The spirit for CWE-89 (SQL injection). The Sink is a SQL query string that contains `SELECT`, `INSERT`, `UPDATE` or `DELETE` and is built by template literal interpolation or `+` concatenation.
- **Genderuwo**: The spirit for CWE-1321 (prototype pollution). The Sink is a recursive object merge or assignment that lacks guards for the `__proto__`, `constructor` and `prototype` keys.
- **RajahGraphData**: The output object with a `nodes` array and an `edges` array, compatible with `@xyflow/react`.
- **Graph_Node**: An entry in `nodes` with `id`, `lineNumber`, `kind` (`source`, `transform` or `sink`) and `status` (`cursed` or `cleansed`).
- **Graph_Edge**: An entry in `edges` with `id`, `source`, `target` and `status` (`cursed` or `cleansed`).
- **Cursed**: The status of a node or edge that belongs to an unmitigated Taint_Path.
- **Cleansed**: The status of a node or edge that belongs to a Taint_Path whose Sink is protected by a safe pattern.
- **Parse_Warning**: A structured, non-throwing result that describes a syntax error in the Source_Code.

## Requirements

### Requirement 1: Client-Side Parsing

**User Story:** As a learner, I want my code parsed in the browser, so that I get instant feedback and my code never leaves my machine.

#### Acceptance Criteria

1. WHEN Source_Code is submitted, THE Parser SHALL parse the Source_Code with `@babel/parser` in the browser without sending the Source_Code to a server.
2. THE Parser SHALL support JavaScript, JSX and TypeScript syntax.
3. WHEN Source_Code of up to 500 lines is submitted, THE Scanner SHALL complete parsing and traversal within 50 ms, measured on the median of 20 runs.
4. THE Traverser SHALL walk the AST with `@babel/traverse`.
5. THE Scanner SHALL scan Source_Code without executing any part of it.

### Requirement 2: Tuyul Detection (CWE-79)

**User Story:** As a learner, I want cross-site scripting paths flagged as Tuyul, so that I can see how untrusted input reaches the DOM.

#### Acceptance Criteria

1. WHEN an Untrusted_Source value reaches the argument of `.html()`, THE Traverser SHALL report a Finding with spirit Tuyul and CWE-79.
2. WHEN an Untrusted_Source value is assigned to `innerHTML`, THE Traverser SHALL report a Finding with spirit Tuyul and CWE-79.
3. WHEN an Untrusted_Source value reaches the argument of `document.write()`, THE Traverser SHALL report a Finding with spirit Tuyul and CWE-79.
4. WHEN an Untrusted_Source value reaches a Sink through intermediate variable assignments, THE Traverser SHALL include each intermediate assignment as a transform node in the Taint_Path.
5. WHEN an Untrusted_Source value is passed to `.text()` or assigned to `textContent`, THE Traverser SHALL report the path as Cleansed.

### Requirement 3: Santet Detection (CWE-95)

**User Story:** As a learner, I want dynamic code execution flagged as Santet, so that I can see how a string becomes running code.

#### Acceptance Criteria

1. WHEN a non-literal string expression reaches the argument of `eval()`, THE Traverser SHALL report a Finding with spirit Santet and CWE-95.
2. WHEN a non-literal string expression reaches the arguments of `new Function()`, THE Traverser SHALL report a Finding with spirit Santet and CWE-95.
3. WHEN the argument of `eval()` or `new Function()` is a string literal with no interpolation, THE Traverser SHALL report no Santet Finding for that call.
4. WHEN Source_Code replaces `eval()` with `JSON.parse()` on the same data, THE Traverser SHALL report the path as Cleansed or report no Finding for that data.

### Requirement 4: Banaspati Detection (CWE-89)

**User Story:** As a learner, I want SQL injection flagged as Banaspati, so that I can see how string building corrupts a query.

#### Acceptance Criteria

1. WHEN a template literal with at least one interpolated expression contains a `SELECT`, `INSERT`, `UPDATE` or `DELETE` keyword and is passed as a query, THE Traverser SHALL report a Finding with spirit Banaspati and CWE-89.
2. WHEN a `+` concatenation that includes a non-literal operand builds a string that contains a `SELECT`, `INSERT`, `UPDATE` or `DELETE` keyword and the string is passed as a query, THE Traverser SHALL report a Finding with spirit Banaspati and CWE-89.
3. WHEN the SQL keyword matching is performed, THE Traverser SHALL match keywords case-insensitively.
4. WHEN a query uses placeholders and passes values as a separate parameters argument, THE Traverser SHALL report the path as Cleansed.

### Requirement 5: Genderuwo Detection (CWE-1321)

**User Story:** As a learner, I want unsafe recursive merges flagged as Genderuwo, so that I can see how prototype pollution spreads.

#### Acceptance Criteria

1. WHEN a recursive object merge or assignment writes properties from an untrusted object by dynamic key and does not guard the keys `__proto__`, `constructor` and `prototype`, THE Traverser SHALL report a Finding with spirit Genderuwo and CWE-1321.
2. WHEN the merge function checks each key against `__proto__`, `constructor` and `prototype` before assignment, THE Traverser SHALL report the path as Cleansed.
3. WHEN the merge function uses `Object.hasOwn` together with a key allowlist before assignment, THE Traverser SHALL report the path as Cleansed.
4. WHEN a function recurses on a nested value and assigns `target[key]` with a dynamic key, THE Traverser SHALL treat the function as a recursive merge.

### Requirement 6: Rajah Graph Output

**User Story:** As a learner, I want a graph of each curse path, so that I can follow the flow from source to sink visually.

#### Acceptance Criteria

1. THE Graph_Builder SHALL return `RajahGraphData` that contains a `nodes` array and an `edges` array.
2. THE Graph_Builder SHALL give every Graph_Node a unique `id`, a `lineNumber`, a `kind` of `source`, `transform` or `sink`, and a `status` of `cursed` or `cleansed`.
3. THE Graph_Builder SHALL set the `lineNumber` of each Graph_Node to the one-based line of the matching AST location in the Source_Code.
4. THE Graph_Builder SHALL give every Graph_Edge a unique `id`, a `source` that references an existing Graph_Node `id`, and a `target` that references an existing Graph_Node `id`.
5. THE Graph_Builder SHALL emit `RajahGraphData` that `@xyflow/react` accepts as nodes and edges without conversion by the consumer, apart from layout positions.
6. WHEN a Finding is reported, THE Graph_Builder SHALL include at least one node of kind `source` and one node of kind `sink` for that Finding.
7. WHEN the Scanner reports a Finding, THE Graph_Builder SHALL attach the spirit name and CWE identifier to the sink node.
8. FOR ALL valid `RajahGraphData` objects, serializing to JSON and parsing the result SHALL produce an equivalent object (round-trip property).

### Requirement 7: Vulnerable Code Behavior

**User Story:** As a learner, I want the scanner to show my vulnerable code as cursed, so that I know which lines to fix.

#### Acceptance Criteria

1. WHEN vulnerable mission Source_Code is scanned, THE Scanner SHALL return at least one Finding whose nodes and edges all have status `cursed`.
2. WHEN a Finding is reported, THE Scanner SHALL report the exact line number of the source node and of the sink node.
3. WHEN the same Source_Code is scanned twice, THE Scanner SHALL return identical `RajahGraphData` both times (idempotence).

### Requirement 8: Patched Code Behavior

**User Story:** As a learner, I want the scanner to show my fix as cleansed, so that I can confirm the curse is lifted.

#### Acceptance Criteria

1. WHEN patched mission Source_Code is scanned, THE Scanner SHALL return zero cursed paths.
2. WHEN a previously cursed Taint_Path becomes protected by a safe pattern, THE Graph_Builder SHALL set the status of every node and edge on that path to `cleansed`.
3. WHEN Source_Code contains no Untrusted_Source and no Sink, THE Scanner SHALL return `RajahGraphData` with empty `nodes` and `edges` arrays.
4. IF a learner deletes the vulnerable code instead of fixing it, THEN THE Scanner SHALL return no cursed paths and no cleansed paths, so that the mission verifier can detect the missing functional behavior.

### Requirement 9: Graceful Syntax Error Handling

**User Story:** As a learner, I want a clear warning when my code has a syntax error, so that I can keep editing without the page breaking.

#### Acceptance Criteria

1. IF the Source_Code contains a syntax error, THEN THE Parser SHALL return a Parse_Warning instead of throwing an exception.
2. IF the Source_Code contains a syntax error, THEN THE Parse_Warning SHALL contain the error message, the line number and the column number reported by Babel.
3. IF the Source_Code contains a syntax error, THEN THE Scanner SHALL return `RajahGraphData` with empty `nodes` and `edges` arrays together with the Parse_Warning.
4. IF the Source_Code is an empty string, THEN THE Scanner SHALL return empty `RajahGraphData` and no Parse_Warning.
5. WHEN the Source_Code is corrected after a syntax error, THE Scanner SHALL return a result with no Parse_Warning on the next scan.
6. IF an unexpected internal error occurs during traversal, THEN THE Scanner SHALL return a Parse_Warning that describes the failure and SHALL leave the calling UI running.
