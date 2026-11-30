---
inclusion: always
---

# Sengkala Code Standards & Commit Steering

Follow these engineering standards from `AGENTS.md` on every task:

## Tiered Commenting (WHY over WHAT)
Add concise Indonesian or English comments with visual badges on non-obvious logic, explaining **why** and **what security risk** is mitigated, plus a brief TSDoc (`/** ... */`) summary on exported functions:
- 🔴 `[CRITICAL - SECURITY & SANDBOX]`: `iframe` sandbox isolation (`allow-scripts` without `allow-same-origin`), `runToken` validation, zero server RCE, API error sanitization, GitHub host validation, secret protection.
- 🟡 `[CORE LOGIC - ENGINE & PEDAGOGY]`: AST `source -> sink` taint tracing, Rajah graph building, Dual-Gate Ruwatan evaluation, Socratic hint ladder, Summon Mode ranking.
- 🟢 `[PLUMBING / TS HELPERS / TESTS]`: Type adapters, diff/JSON helpers, Monaco/xyflow configuration, unit & property-based test fixtures.

## Verification & Commits
- Never use `eval`, `new Function`, `vm`, or `child_process` in scanner or server routes.
- Never render `SuspectFile.source` or mentor output via `dangerouslySetInnerHTML`.
- Follow Conventional Commits in English (`type(scope): imperative subject`, max 72 chars, no trailing period) with scopes `scanner`, `ruwatan`, `summon`, `mentor`, `ui`, `missions`, `kiro`, `docs`, or `repo`.
