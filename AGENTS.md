<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Sengkala — Project Rules for AI Agents

Aturan ini berlaku untuk seluruh repo `Sengkala` (Kiroween 2026 — Costume Contest).
Instruksi eksplisit pengguna menjadi acuan utama; ikuti juga aturan pada
[DESIGN.md](DESIGN.md) dan direktori [.kiro/](.kiro/) sebelum menulis kode.

## Superpowers Rule (CRITICAL & AUTOMATIC)

> **MANDATORY PROTOCOL**: AI Agent WAJIB membaca dan menerapkan skill `using-superpowers` (`C:\Users\Lenovo\.gemini\config\skills\using-superpowers\SKILL.md`) di awal setiap sesi/chat tanpa terkecuali, sebelum merespons atau melakukan aksi apapun.

## Konteks dan dokumentasi

- Baca [DESIGN.md](DESIGN.md), [.kiro/steering/design-system.md](.kiro/steering/design-system.md),
  [.kiro/steering/security-pedagogy.md](.kiro/steering/security-pedagogy.md), dan
  spec terkait di `.kiro/specs/` sebelum mengubah alur aplikasi.
- Bedakan implementasi aktif, fixture misi lokal (*Kitab Primbon*), dan integrasi
  eksternal (*GitHub Summon Mode* / *AI Mentor API*). Jangan mengklaim fitur sudah
  terhubung end-to-end jika masih berupa mock atau fallback lokal.
- Perbarui dokumen spec/desain yang relevan jika kontrak tipe atau perilaku berubah.
- Jangan menambah laporan eksperimen, salinan prompt mentah, atau log audit sementara
  ke source utama (`src/`).

## Bahasa dan UI

- Komunikasi dengan pengguna dan dokumentasi internal menggunakan Bahasa Indonesia.
- Identifier, nama file, fungsi, variabel, dan tipe baru menggunakan Bahasa Inggris.
- Commit subject dan body menggunakan Bahasa Inggris.
- Komentar teknis dan dokumentasi kode dapat menggunakan Bahasa Indonesia dengan
  format **Tiered Commenting** untuk memudahkan audit dan pemahaman logika.
- **UI Aplikasi Sengkala** menggunakan **Bahasa Inggris** dengan istilah autentik
  **Javanese Dark Folklore** (*Kitab Primbon*, *Ruwatan*, *Rajah*, *Tuyul*,
  *Santet*, *Banaspati*, *Genderuwo*, *Sengkala*).
- Pertahankan palet warna (`#0E0D0C`, `#181614`, `#F2ECE1`, `#C83E2B`, `#C99A49`,
  `#3B8C6E`), sudut tajam `0px`, sprite `image-rendering: pixelated`, dan larangan
  karakter em dash (`—`) pada teks UI sesuai `.kiro/steering/design-system.md`.

## Standar komentar kode (Tiered Commenting)

Untuk mempermudah audit dan pemahaman developer terhadap logika teknis (khususnya
engine AST scanner, sandbox runner, dan API routes), terapkan format komentar
bertingkat dengan visual badge:

- 🔴 **`[CRITICAL - SECURITY & SANDBOX]`**:
  Logika gerbang keamanan, isolasi `iframe` (`sandbox="allow-scripts"` tanpa
  `allow-same-origin`), validasi `runToken`, pencegahan RCE server, sanitasi error
  API, validasi host GitHub, dan proteksi secret (`LLM_API_KEY`, `GITHUB_TOKEN`).
- 🟡 **`[CORE LOGIC - ENGINE & PEDAGOGY]`**:
  Logika alur utama: deteksi taint AST `source -> sink`, pembentukan graf *Rajah*,
  evaluasi *Dual-Gate Ruwatan* (Gate 1 Functional + Gate 2 Exploit), *hint ladder*
  AI Mentor (no-spoiler), dan peringkat *Summon Mode*.
- 🟢 **`[PLUMBING / TS HELPERS / TESTS]`**:
  Adapter tipe data, helper diff/parsing JSON, konfigurasi Monaco/React Flow,
  serta skenario unit test dan property-based test.
- **Prinsip Anotasi**:
  Jelaskan alasan (**WHY**) dan risiko keamanan di balik baris kode, bukan sekadar
  mengulang apa yang ditulis sintaks. Sertakan ringkasan alur fungsi pada header
  TSDoc (`/** ... */`).

## Struktur dan pembagian tanggung jawab

```text
.kiro/
  steering/         # Aturan desain Nusantara & pedagogi keamanan (always included)
  specs/            # Spec-Driven Development: ast-curse-scanner, ruwatan-harness, summon-mode
  hooks/            # Agent hooks otomatis (contoh: mission-test-gen)
public/sprites/     # 9 aset pixel-art 32-bit Jawa murni
src/
  app/              # Next.js 16 App Router pages & API routes (/api/summon, /api/mentor)
  lib/scanner/      # AST Curse Scanner murni statis (@babel/parser & @babel/traverse)
  lib/ruwatan/      # Dual-Gate Ruwatan Harness, sandbox iframe runner, diff, fixtures
  lib/summon/       # Input parser, tree filter, GitHub client, scorer, ranker, presets
  lib/mentor/       # Socratic hint ladder, overlap guard, fallback hints, mentor service
  components/       # Komponen UI pixel-sharp (Navbar, RajahGraph, CodeAltar, Console, Postmortem)
tests/              # Vitest unit, property-based, security, dan integration tests
```

- Jangan mengeksekusi kode kiriman pengguna di server Next.js (**Zero Server RCE**).
  JS/jQuery berjalan hanya di `iframe` terisolasi sisi klien; bahasa lain
  (PHP/Python) berjalan di mode **Static Ritual** tanpa eksekusi runtime.
- Jangan menduplikasi fungsi `scan()` atau `runRuwatan()` di modul lain; gunakan
  satu entry point resmi masing-masing spec.
- Route handler Next.js 16 mengikuti aturan Cache Components: baca panduan di
  `node_modules/next/dist/docs/` sebelum menulis API route baru.

## Data, artefak dan keamanan

- Jangan menimpa `.env` atau `.env.local`, dan jangan mencetak `LLM_API_KEY` atau
  `GITHUB_TOKEN` ke log, response API, maupun client bundle (`NEXT_PUBLIC_*`
  bukan tempat secret). `.env.example` hanya berisi placeholder tanpa secret.
- Jangan mempercayai kode atau HTML dari input pengguna maupun output LLM.
  Jangan pernah merender `SuspectFile.source` atau pesan mentor dengan
  `dangerouslySetInnerHTML`.
- Jangan menggunakan `eval`, `new Function`, `vm`, atau `child_process` pada kode
  scanner maupun route handler server.

## Verifikasi

- Jalankan pemeriksaan yang relevan setelah perubahan:
  - Unit & property tests: `npm test`
  - Linting: `npm run lint`
  - Production build & typecheck: `npm run build`
- Jangan memanggil LLM live atau GitHub API live di unit test; gunakan mock/fixture
  lokal dan demo presets offline.
- Laporkan hasil dan cakupan verifikasi secara jujur sesuai output perintah terakhir.

## Git dan cleanup

- Stage, commit, dan push adalah tindakan terpisah. Lakukan hanya sesuai instruksi
  pengguna; izin `git add` bukan izin commit atau push.
- Jangan memakai `git reset`, `git clean`, atau force push untuk merapikan repo.
- Sebelum commit yang diizinkan, periksa diff staged dan pastikan `.env.local`,
  secret, serta file sementara tidak ikut ter-commit.

## Commit convention

Mengikuti Conventional Commits dalam Bahasa Inggris:

```text
type(scope): imperative subject

- Describe the concrete behavior or structural change
- Explain relevant validation or limitations when needed
```

- Type: `feat`, `fix`, `refactor`, `docs`, `chore`, `test`, `build`, atau `ci`.
- Scope sesuai komponen Sengkala: `scanner`, `ruwatan`, `summon`, `mentor`, `ui`,
  `missions`, `kiro`, `docs`, atau `repo`.
- Gunakan kata kerja imperatif (`add`, `implement`, `fix`, `refactor`, `update`,
  `enforce`). Subject ringkas maksimal 72 karakter tanpa titik penutup.
- Untuk perubahan besar, pisahkan subject dan body dengan satu baris kosong
  berisi bullet hasil akhir. Perubahan kecil cukup subject.

Contoh:

```text
feat(scanner): implement Babel AST taint tracer for Tuyul and Santet

- Add pure parse() and trace() pipeline without dynamic execution
- Emit deterministic RajahGraphData nodes and edges with line numbers
- Verify with unit and property-based Vitest suites
```

```text
feat(ruwatan): add isolated iframe sandbox runner with 1500ms timeout
docs(kiro): align mission test hook glob with ruwatan fixtures path
fix(ui): enforce 0px radius and WCAG focus ring on Primbon cards
```
