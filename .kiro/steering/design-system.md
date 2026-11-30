---
inclusion: always
---

# Sengkala Design System & Anti-Slop Steering

You are building **Sengkala**, an interactive cybersecurity training sandbox styled in **32-bit dark Javanese folklore pixel art** (`Costume Contest` category).

## Mandatory Visual Rules
1. **Strict Palette (No Neon Purple/Blue AI Slop):**
   - Background: `#0E0D0C` (Obsidian Kemenyan)
   - Surface / Panels: `#181614` (Dark Ebony Stone) and `#141210`
   - Structural Borders: `#2D2824` or `#3A3229` (`1px` or `2px` solid)
   - Primary Text: `#F2ECE1` (Kain Mori Parchment)
   - Secondary Text: `#A89F91` (Aged Sandstone)
   - Threat / Curse: `#C83E2B` (Cinnabar Crimson)
   - Primary Focus / CTA: `#C99A49` (Antique Brass Gold)
   - Cleansed / Verified: `#3B8C6E` (Sirih Jade Emerald)
2. **Pixel-Sharp Geometry (`0px` Border Radius):**
   - Never use pill-shaped buttons, rounded-xl SaaS cards, or glassmorphism blur stacks.
   - Render all pixel sprites from `/sprites/*.jpg` with `image-rendering: pixelated`.
3. **Copywriting & Language:**
   - Primary UI language is **English** with authentic **Javanese folklore terms** (*Kitab Primbon*, *Ruwatan*, *Rajah*, *Tuyul*, *Santet*, *Banaspati*, *Genderuwo*, *Sengkala*).
   - **Never** use em dashes (`—`) in UI copy. Use commas, colons, or parentheses.
   - **Never** invent fake user counts, fake testimonials, or fake compliance badges.
4. **Functional Completeness & Accessibility:**
   - Every interactive control must perform a real action.
   - All data-fetching views (e.g., GitHub Summon Mode, AI Mentor) must implement explicit **Loading**, **Empty**, and **Error** states.
   - Preserve keyboard focus rings (`outline: 2px solid #C99A49`) and WCAG AA contrast.
