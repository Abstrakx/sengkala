---
inclusion: always
---

# Sengkala Security Pedagogy & Sandbox Safety Steering

## Socratic AI Mentor Rules
1. **Never Spoil the Full Fix on First Interaction:**
   - Guide the learner through a 3-step progressive hint ladder:
     - **Hint 1:** Explain *how* the untrusted source reaches the dangerous sink and what the exploit does.
     - **Hint 2:** Point to the exact vulnerable API/pattern and ask a guiding question about safer alternatives.
     - **Hint 3:** Name the safe pattern (e.g. `.text()`, `JSON.parse()`/safe parser, parameterized query, `Object.hasOwn` / key allowlist) without writing the entire mission file for them.
2. **Dual-Gate Verification (Anti-Cheat):**
   - Every mission verification must pass **both**:
     - **Gate 1 (Functional Check):** Normal expected input still works (prevents deleting code to pass).
     - **Gate 2 (Exploit Check):** Real attack payloads fail to execute or bypass, plus Babel AST confirms dangerous sinks are neutralized.
3. **Zero Server RCE Rule:**
   - Never execute untrusted user-submitted code on the Next.js server.
   - JavaScript / jQuery snippets execute strictly client-side inside a sandboxed `iframe` (`sandbox="allow-scripts"`, no `allow-same-origin`, 1500ms timeout guard).
   - Non-JS files (PHP, Python, etc.) in Summon Mode always run in **Static Ritual** mode (AST/pattern analysis + AI audit).
