# Sengkala Design Direction (`DESIGN.md`)

## Identity & Concept
- **Product:** Sengkala (Kiroween 2026 — Costume Contest)
- **Theme:** Dark Javanese Folklore Cybersecurity Sandbox
- **Visual Language:** 32-bit dark fantasy pixel art sprites (`image-rendering: pixelated`) paired with razor-sharp (`0px` corner radius) dark editorial/monospace UI panels.
- **Dial:** `ENERGY 3 / RHYTHM 2 / MOTION 2`

## Color Tokens
- **Obsidian Kemenyan (`#0E0D0C`)**: Primary canvas and sprite backdrop.
- **Dark Ebony Stone (`#181614`)**: Panel surfaces, cards, editor frame.
- **Charred Bronze Border (`#2D2824` / `#3A3229`)**: Crisp 1px–2px structural borders.
- **Kain Mori Parchment (`#F2ECE1`)**: Primary headings & high-contrast body text.
- **Aged Sandstone (`#A89F91`)**: Secondary metadata & descriptions.
- **Cinnabar Crimson (`#C83E2B`)**: Active curse, vulnerable taint path, Gate 2 fail.
- **Antique Brass Gold (`#C99A49`)**: Primary interactive CTA, Gunungan crest, Batik Kawung trim.
- **Sirih Jade Emerald (`#3B8C6E`)**: Ruwatan verified, cleansed Rajah graph, Gate 1/2 pass.

## Typography
- **Display / Headings / Console:** `JetBrains Mono` / `Consolas` monospace.
- **Prose / Hints / Postmortem:** Clean sans-serif (`IBM Plex Sans` / `Inter` fallback) for high readability.

## Sprite Assets (`public/sprites/`)
- `tuyul.jpg` — Bab 01: jQuery `.html()` DOM XSS (CWE-79)
- `santet.jpg` — Bab 02: `eval()` / Remote Code Injection (CWE-95)
- `banaspati.jpg` — Bab 03: Raw SQL String Injection (CWE-89)
- `genderuwo.jpg` — Bab 04: Prototype Pollution `__proto__` (CWE-1321)
- `ruwatan-seal.jpg` — Keris & Rajah cleansing emblem (Navbar logo & Victory altar)
- `gunungan-wayang.jpg` — Hero crest & Postmortem header emblem
- `pedupaan-kemenyan.jpg` — Live ritual status indicator
- `primbon-book.jpg` — Kitab Primbon grimoire & Summon Mode panel
- `batik-kawung-trim.jpg` — Horizontal geometric divider strip
