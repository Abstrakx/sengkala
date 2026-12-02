# Sengkala

**Cleanse haunted codebases by patching real exploits in a Javanese dark folklore security sandbox.**

Built for **Kiroween 2026 (Costume Contest)** using **Kiro** (Specs, Steering Docs, and Agent Hooks).

---

## What Is Sengkala?

**Sengkala** is an interactive cybersecurity training and exploit-testing sandbox styled in **32-bit Javanese dark folklore pixel art**. Instead of passively reading linter warnings, developers inspect live **Rajah Taint Graphs** (`source -> transform -> sink`), patch legacy vulnerabilities by hand in Monaco Editor, and trigger a **Ruwatan** verification ritual that runs real exploit payloads inside an isolated browser sandbox.

### Core Modes
1. **Lore & Javanese Bestiary (`/`):** Introduces the cultural roots behind Javanese folklore terms (*Ruwatan*, *Primbon*, *Rajah*, *Pedupaan Kemenyan*, *Gunungan Wayang*, *Batik Kawung*) alongside folklore video modals and direct links into each mission.
2. **Kitab Primbon (`/primbon` & `/mission/[id]`):** Four 1-click playable curated legacy JavaScript/jQuery missions with live client-side AST scanning, progressive 3-step Socratic hints, a Dual-Gate Ruwatan harness, and a **Postmortem Diff** screen (`/mission/[id]/postmortem`).
3. **Summon Mode (`/summon`):** Accepts any public GitHub repository URL, single file URL, raw code snippet, or 2 built-in offline demo presets. Pre-scans and ranks the top 3 suspect files, routing JavaScript/TypeScript files to `LIVE_SANDBOX` and non-JS files (PHP/Python) to `STATIC_RITUAL`, paired with an OpenAI-compatible **Socratic AI Mentor** (`/api/mentor`) and deterministic offline fallbacks.
4. **Ruwatan Ledger (`/ledger`):** Local progress log tracking cleansed curses across sessions.

---

## The Javanese Bestiary (Curated CWE Missions)

> **Cultural Note:** Traditionally, a *Primbon* is a Javanese almanac of calculation and omen rather than a book of curses, and *Sengkala* is classically known through *Candra Sengkala* (symbolic word chronograms) as well as everyday speech for misfortune to ward off. Sengkala adapts these motifs respectfully to connect Javanese oral tradition with concrete OWASP/CWE vulnerability classes.

| Chapter | Spirit | CWE | Folklore Parallel | Vulnerability Pattern |
|---|---|---|---|---|
| **Bab 01** | **Tuyul** | `CWE-79` | Silent pilferer that slips into homes unnoticed | Unsanitized `location.hash` flowing into jQuery `.html()` (DOM XSS) |
| **Bab 02** | **Santet** | `CWE-95` | Remote harm transmitted through a hidden medium | Untrusted formula string passed to `eval()` / `new Function()` |
| **Bab 03** | **Banaspati** | `CWE-89` | Fierce spectral flame that scorches barriers | Raw string concatenation inside SQL queries (`db.query(...)`) |
| **Bab 04** | **Genderuwo** | `CWE-1321` | Shadowy shapeshifter impersonating household members | Unguarded recursive object merge enabling `__proto__` pollution |

---

## Architecture & Zero Server RCE Security Model

```mermaid
flowchart TD
    A["Entry Gate (Lore / Kitab Primbon / Summon Mode)"] --> B["Client AST Curse Scanner (@babel/parser + @babel/traverse)"]
    B --> C["Rajah Taint Graph (@xyflow/react)"]
    A --> D["POST /api/summon (GitHub Trees + Raw Fetch + Ranker)"]
    D -->|"JS/TS (LIVE_SANDBOX)"| E["Workspace: Monaco Editor + Dual-Gate Ruwatan Harness"]
    D -->|"PHP/Python (STATIC_RITUAL)"| F["Static Audit Panel (Zero Execution)"]
    C --> E
    E -->|"Click PERFORM RUWATAN"| G["Isolated iframe (sandbox=allow-scripts, no same-origin, 1500ms guard)"]
    G -->|"Gate 1 Functional + Gate 2 Exploit + AST Check"| H["Ruwatan Complete: Sirih Jade Graph + Diff + Receipt"]
    E -->|"Summon Hints"| I["POST /api/mentor (OpenAI-Compatible + Overlap Guard + 12 Fallbacks)"]
```

### Security Invariants
- **Zero Server RCE:** Untrusted learner code is never executed on the Next.js server. JavaScript/jQuery snippets execute strictly client-side inside a fresh per-run `iframe` with `sandbox="allow-scripts"` (no `allow-same-origin`), CSP `default-src 'none'; script-src 'unsafe-inline'`, random `runToken` message validation, and a `1500ms` timeout guard.
- **Dual-Gate Anti-Cheat:** Every Ruwatan check requires both **Gate 1 (Functional Check)** so deleting code cannot pass, and **Gate 2 (Exploit Payload + Babel AST Sink Check)**.
- **Prompt Injection & Secret Protection:** `/api/mentor` wraps submitted code inside dynamic backtick fences, instructs the model to treat code strictly as untrusted data, filters completions that reflect `LLM_API_KEY` or `GITHUB_TOKEN`, and discards near-complete patch spoilers via an 80% line-overlap check.
- **No Raw HTML Rendering:** Fetched repository source and mentor text are rendered strictly as React text (never `dangerouslySetInnerHTML`).

---

## How Kiro Powered This Build (`.kiro/`)

The entire core engine and verification suite was built spec-first using Kiro's native workflow artifacts committed in `.kiro/`:

- **Steering Docs (`.kiro/steering/`):**
  - `design-system.md`: Locks the Javanese dark folklore palette (`#0E0D0C`, `#181614`, `#F2ECE1`, `#C83E2B`, `#C99A49`, `#3B8C6E`), `0px` pixel-sharp geometry, `image-rendering: pixelated` sprites, WCAG focus rings, and anti-slop rules (no em dashes, no fake stats).
  - `security-pedagogy.md`: Enforces the 3-step Socratic hint ladder, Dual-Gate anti-cheat rule, and Zero Server RCE boundary.
  - `code-standards.md`: Enforces tiered security/logic commenting (`🔴`, `🟡`, `🟢`) and Conventional Commits.
- **Spec-Driven Development (`.kiro/specs/`):**
  - `ast-curse-scanner`: Formal requirements, design, correctness properties, and wave-ordered tasks for `src/lib/scanner/`.
  - `ruwatan-harness`: Formal spec for the isolated `iframe` sandbox runner, Gate 1/Gate 2 evaluation, diff builder, and SHA-256 verification receipt in `src/lib/ruwatan/`.
  - `summon-mode`: Formal spec for GitHub REST scanning, offline demo presets, Socratic hint ladder, and `/api/summon` + `/api/mentor` route handlers.
- **Agent Hooks (`.kiro/hooks/`):**
  - `mission-test-gen.kiro.hook`: Automatically triggers whenever a mission fixture in `src/lib/ruwatan/fixtures/*.ts` is created or edited to verify vulnerable baseline failure, empty-code anti-cheat failure, and reference-patch pass.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router, Cache Components, Turbopack), React 19, TypeScript, Tailwind CSS v4
- **Editor & Visualization:** Monaco Editor (`@monaco-editor/react`), React Flow (`@xyflow/react`)
- **Static Analysis:** `@babel/parser`, `@babel/traverse`
- **Testing:** Vitest, `fast-check` (property-based testing), `jsdom`, Testing Library
- **AI Integration:** OpenAI-compatible Chat Completions API (configurable via environment variables, with deterministic offline fallback hints)

---

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables (optional):**
   Copy `.env.example` to `.env.local` and fill in your OpenAI-compatible provider credentials (works with OpenAI, OpenRouter, Groq, Gemini OpenAI-compatible endpoint, or local Ollama). All 4 *Kitab Primbon* missions and *Summon Mode* offline demo presets work even without API keys.
   ```bash
   cp .env.example .env.local
   ```
   ```env
   LLM_BASE_URL=https://api.openai.com/v1
   LLM_API_KEY=your_api_key_here
   LLM_MODEL=gpt-4o-mini
   GITHUB_TOKEN=
   ```

3. **Run the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

4. **Verify tests, lint, and production build:**
   ```bash
   npm test
   npm run lint
   npm run build
   ```

---

## Repository Layout

```text
.kiro/
  hooks/              # Automated mission-test-gen Agent Hook
  specs/              # ast-curse-scanner, ruwatan-harness, summon-mode
  steering/           # design-system, security-pedagogy, code-standards
public/sprites/       # 9 custom 32-bit Javanese dark folklore pixel sprites
src/
  app/                # Next.js 16 App Router pages & POST /api/summon, /api/mentor
  components/         # Pixel-sharp UI (Navbar, Bestiary, RajahGraph, Workspace, RuwatanPanel, Summon)
  content/            # Javanese folklore lore copy & cultural entries
  lib/
    scanner/          # Pure client-side Babel AST taint scanner
    ruwatan/          # Isolated iframe sandbox runner, Dual-Gate harness, diff, receipts, fixtures
    summon/           # Input parser, tree filter, GitHub client, scorer, ranker, demo presets
    mentor/           # Socratic hint ladder, overlap guard, fallback hints, mentor service
  missions/           # 4 curated Kitab Primbon missions (Tuyul, Santet, Banaspati, Genderuwo)
tests/                # Vitest unit, property-based (fast-check), UI, and security audit suites
```
