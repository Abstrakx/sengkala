// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Generator fast-check bersama untuk property test Summon Mode.
// Hanya data sintetis lokal: tidak ada panggilan GitHub atau LLM live.
import fc from 'fast-check';
import type { CurseKind, HintLevel, MentorRequestBody } from '../../src/lib/mentor/types';
import type { GitTreeEntry, ScoredCandidateInput } from '../../src/lib/summon/types';

/** Batas ukuran blob Tree_Filter (Requirement 2.4). */
export const MIN_BLOB_SIZE = 1;
export const MAX_BLOB_SIZE = 200000;

const nameChar = fc.constantFrom(
  ...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-'.split(''),
);

/** Nama owner/repo valid (`^[A-Za-z0-9_.-]+$`), bukan "." / ".." / berakhiran ".git". (Req 1.7) */
export const validNameArb: fc.Arbitrary<string> = fc
  .array(nameChar, { minLength: 1, maxLength: 20 })
  .map((cs) => cs.join(''));

export const validOwnerRepoArb: fc.Arbitrary<{ owner: string; repo: string }> = fc.record({
  owner: validNameArb,
  repo: validNameArb,
});

/** Pasangan tidak valid: owner atau repo kosong / berisi karakter di luar allowlist. */
const badChar = fc.constantFrom(' ', '/', '?', '#', '%', '\\', ':', '@', '<', '>', '"', "'");
const badNameArb: fc.Arbitrary<string> = fc.oneof(
  fc.constant(''),
  fc.tuple(validNameArb, badChar, validNameArb).map(([a, c, b]) => `${a}${c}${b}`),
);

export const invalidOwnerRepoArb: fc.Arbitrary<{ owner: string; repo: string }> = fc.oneof(
  fc.record({ owner: badNameArb, repo: validNameArb }),
  fc.record({ owner: validNameArb, repo: badNameArb }),
);

/** URL repo / file bergaya GitHub dengan varian trailing slash dan `.git`. */
export const githubRepoUrlArb: fc.Arbitrary<{ url: string; owner: string; repo: string }> = fc
  .tuple(validOwnerRepoArb, fc.constantFrom('', '/', '.git'), fc.constantFrom('https://', 'http://'))
  .map(([{ owner, repo }, suffix, scheme]) => ({
    url: `${scheme}github.com/${owner}/${repo}${suffix}`,
    owner,
    repo,
  }));

const pathSegArb = fc
  .array(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789_-'.split('')), {
    minLength: 1,
    maxLength: 8,
  })
  .map((cs) => cs.join(''));

export const githubFileUrlArb: fc.Arbitrary<{
  url: string;
  owner: string;
  repo: string;
  ref: string;
  path: string;
}> = fc
  .tuple(
    validOwnerRepoArb,
    pathSegArb,
    fc.array(pathSegArb, { minLength: 1, maxLength: 3 }),
    fc.constantFrom('js', 'ts', 'php', 'py'),
  )
  .map(([{ owner, repo }, ref, dirs, ext]) => {
    const path = `${dirs.join('/')}.${ext}`;
    return { url: `https://github.com/${owner}/${repo}/blob/${ref}/${path}`, owner, repo, ref, path };
  });

/** URL dengan host bukan github.com. */
export const nonGithubUrlArb: fc.Arbitrary<string> = fc
  .tuple(
    fc.constantFrom('gitlab.com', 'bitbucket.org', 'example.com', 'github.com.evil.io', 'evilgithub.com', 'api.github.com'),
    validOwnerRepoArb,
  )
  .map(([host, { owner, repo }]) => `https://${host}/${owner}/${repo}`);

/** URL GitHub tanpa owner atau repo. */
export const githubUrlMissingPartsArb: fc.Arbitrary<string> = fc.oneof(
  fc.constant('https://github.com'),
  fc.constant('https://github.com/'),
  validNameArb.map((o) => `https://github.com/${o}`),
  validNameArb.map((o) => `https://github.com/${o}/`),
);

// ---------------------------------------------------------------------------
// Git tree entries (Req 2.9, 2.10)
// ---------------------------------------------------------------------------

const EXCLUDED_BINARY_EXT = ['png', 'jpg', 'gif', 'woff2', 'ttf', 'zip', 'exe', 'mp4', 'pdf'];
const LOCKFILES = ['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'composer.lock', 'Pipfile.lock', 'poetry.lock'];

const dirArb = fc.array(pathSegArb, { minLength: 0, maxLength: 3 });
const joinPath = (dirs: string[], file: string) => [...dirs, file].join('/');

const validSizeArb = fc.integer({ min: MIN_BLOB_SIZE, max: MAX_BLOB_SIZE });

/** Blob valid: ekstensi kode, ukuran 1..200000, bukan Excluded_Path. */
export const validFileEntryArb: fc.Arbitrary<GitTreeEntry> = fc
  .tuple(dirArb, pathSegArb, fc.constantFrom('js', 'ts', 'jsx', 'tsx', 'php', 'py'), validSizeArb)
  .map(([dirs, base, ext, size]) => ({
    path: joinPath(['src', ...dirs], `${base}.${ext}`),
    type: 'blob' as const,
    size,
  }));

/** Entri yang wajib dibuang karena Excluded_Path. */
export const excludedPathEntryArb: fc.Arbitrary<GitTreeEntry> = fc.oneof(
  fc
    .tuple(dirArb, pathSegArb, fc.constantFrom('js', 'php', 'py'), validSizeArb)
    .map(([dirs, base, ext, size]) => ({
      path: joinPath(['node_modules', ...dirs], `${base}.${ext}`),
      type: 'blob' as const,
      size,
    })),
  fc.tuple(dirArb, fc.constantFrom(...LOCKFILES), validSizeArb).map(([dirs, f, size]) => ({
    path: joinPath(dirs, f),
    type: 'blob' as const,
    size,
  })),
  fc
    .tuple(dirArb, pathSegArb, fc.constantFrom(...EXCLUDED_BINARY_EXT), validSizeArb)
    .map(([dirs, base, ext, size]) => ({ path: joinPath(dirs, `${base}.${ext}`), type: 'blob' as const, size })),
  fc.tuple(dirArb, pathSegArb, validSizeArb).map(([dirs, base, size]) => ({
    path: joinPath(dirs, `${base}.min.js`),
    type: 'blob' as const,
    size,
  })),
);

/** Blob kode normal tetapi ukuran di luar 1..200000 (0, negatif, > batas, atau tanpa size). */
export const outOfRangeSizeEntryArb: fc.Arbitrary<GitTreeEntry> = fc
  .tuple(
    dirArb,
    pathSegArb,
    fc.constantFrom('js', 'ts', 'php', 'py'),
    fc.oneof(
      fc.constant<number | undefined>(0),
      fc.integer({ min: -1000, max: -1 }),
      fc.integer({ min: MAX_BLOB_SIZE + 1, max: MAX_BLOB_SIZE * 10 }),
      fc.constant<number | undefined>(undefined),
    ),
  )
  .map(([dirs, base, ext, size]) => {
    const entry: GitTreeEntry = { path: joinPath(['src', ...dirs], `${base}.${ext}`), type: 'blob' };
    if (size !== undefined) entry.size = size;
    return entry;
  });

/** Entri direktori (type "tree"): tidak boleh lolos filter. */
export const treeDirEntryArb: fc.Arbitrary<GitTreeEntry> = fc
  .tuple(dirArb, pathSegArb)
  .map(([dirs, name]) => ({ path: joinPath(['src', ...dirs], name), type: 'tree' as const }));

/** Campuran entri: valid, excluded, ukuran di luar rentang, dan direktori. */
export const gitTreeEntriesArb: fc.Arbitrary<GitTreeEntry[]> = fc.array(
  fc.oneof(
    { arbitrary: validFileEntryArb, weight: 3 },
    { arbitrary: excludedPathEntryArb, weight: 2 },
    { arbitrary: outOfRangeSizeEntryArb, weight: 2 },
    { arbitrary: treeDirEntryArb, weight: 1 },
  ),
  { maxLength: 40 },
);

// ---------------------------------------------------------------------------
// Snippet kode (data tidak tepercaya; tidak pernah dieksekusi)
// ---------------------------------------------------------------------------

const identArb = fc.stringMatching(/^[a-z][a-z0-9]{0,7}$/);

/** Snippet JS/TS mirip nyata: sebagian berisi sink berbahaya, sebagian aman. */
export const jsLikeSnippetArb: fc.Arbitrary<string> = fc
  .tuple(
    identArb,
    fc.constantFrom(
      (v: string) => `const ${v} = location.hash;\ndocument.body.innerHTML = ${v};`,
      (v: string) => `const ${v} = new URLSearchParams(location.search).get('q');\neval(${v});`,
      (v: string) => `const ${v} = req.query.id;\ndb.query("SELECT * FROM t WHERE id = " + ${v});`,
      (v: string) => `const ${v} = document.title;\ndocument.body.textContent = ${v};`,
      (v: string) => `function ${v}(a: number, b: number) { return a + b; }`,
      (v: string) => `$('#out').html(${v});`,
    ),
  )
  .map(([v, make]) => make(v));

/** Snippet PHP/Python mirip nyata dengan pola berbahaya atau aman. */
export const otherLangSnippetArb: fc.Arbitrary<string> = fc
  .tuple(
    identArb,
    fc.constantFrom(
      (v: string) => `<?php\n$${v} = $_GET['x'];\neval($${v});`,
      (v: string) => `<?php\n$${v} = unserialize($_POST['d']);`,
      (v: string) => `<?php\necho htmlspecialchars($_GET['${v}']);`,
      (v: string) => `import pickle\n${v} = pickle.loads(data)`,
      (v: string) => `import os\nos.system("ls " + ${v})`,
      (v: string) => `def ${v}(a, b):\n    return a + b`,
    ),
  )
  .map(([v, make]) => make(v));

// ---------------------------------------------------------------------------
// Kandidat ber-skor (Req 3.13)
// ---------------------------------------------------------------------------

const candidatePathArb = fc
  .tuple(pathSegArb, fc.constantFrom('js', 'ts', 'php', 'py'))
  .map(([base, ext]) => `src/${base}.${ext}`);

/** Satu kandidat; ekstensi mengarahkan scoring JS/TS vs heuristik lain. */
export const scoredCandidateArb: fc.Arbitrary<ScoredCandidateInput> = fc.oneof(
  fc.tuple(candidatePathArb, jsLikeSnippetArb).map(([path, source]) => ({ path, source })),
  fc.tuple(candidatePathArb, otherLangSnippetArb).map(([path, source]) => ({ path, source })),
);

/** Daftar kandidat dengan path unik (0 sampai 20, batas fetch Summon_Service). */
export const scoredCandidateListArb: fc.Arbitrary<ScoredCandidateInput[]> = fc.uniqueArray(scoredCandidateArb, {
  maxLength: 20,
  selector: (c) => c.path,
});

// ---------------------------------------------------------------------------
// /api/mentor request body
// ---------------------------------------------------------------------------

export const curseKindArb: fc.Arbitrary<CurseKind> = fc.constantFrom('tuyul', 'santet', 'banaspati', 'genderuwo');
export const hintLevelArb: fc.Arbitrary<HintLevel> = fc.constantFrom<HintLevel>(1, 2, 3);

/** Body valid /api/mentor. */
export const mentorRequestBodyArb: fc.Arbitrary<MentorRequestBody> = fc.record({
  code: fc.oneof(jsLikeSnippetArb, otherLangSnippetArb, fc.string({ maxLength: 200 })),
  curse: curseKindArb,
  hintLevel: hintLevelArb,
});

/** Body tidak valid: field hilang, tipe salah, curse/hintLevel di luar enum. */
export const invalidMentorRequestBodyArb: fc.Arbitrary<unknown> = fc.oneof(
  fc.constant(null),
  fc.constant({}),
  fc.record({ code: fc.constant(42), curse: curseKindArb, hintLevel: hintLevelArb }),
  fc.record({ code: fc.string(), curse: fc.constantFrom('pocong', '', 'TUYUL'), hintLevel: hintLevelArb }),
  fc.record({ code: fc.string(), curse: curseKindArb, hintLevel: fc.constantFrom(0, 4, -1, 1.5, '2') }),
  mentorRequestBodyArb.map(({ code, curse }) => ({ code, curse })),
);

// ---------------------------------------------------------------------------
// Pasangan teks: patch hampir lengkap vs hint parsial (anti-cheat, Req 7.4/7.5)
// ---------------------------------------------------------------------------

const codeLineArb = fc
  .tuple(identArb, identArb)
  .map(([a, b]) => `const ${a} = sanitize(${b}) + "${a}${b}";`);

/** Kode multi-baris unik sebagai basis perbandingan. */
export const submittedCodeArb: fc.Arbitrary<string> = fc
  .uniqueArray(codeLineArb, { minLength: 6, maxLength: 15 })
  .map((lines) => lines.join('\n'));

/**
 * Pasangan (submittedCode, candidateHintText) dengan hint hampir menyalin seluruh
 * kode (>= 90% baris) sehingga overlap guard harus menolak.
 */
export const nearCompletePatchPairArb: fc.Arbitrary<{ submittedCode: string; hint: string }> = submittedCodeArb.map(
  (code) => {
    const lines = code.split('\n');
    // Hanya baris terakhir yang dibuang: sisanya disalin persis.
    return { submittedCode: code, hint: lines.slice(0, -1).join('\n') + '\n// ruwat' };
  },
);

/** Pasangan dengan hint berupa petunjuk prosa pendek tanpa baris kode yang disalin. */
export const partialHintPairArb: fc.Arbitrary<{ submittedCode: string; hint: string }> = fc
  .tuple(
    submittedCodeArb,
    fc.constantFrom(
      'Ask yourself which API treats this value as text instead of markup.',
      'Look at where the untrusted value reaches the sink. What safer call exists?',
      'Consider an allowlist of keys before touching the object.',
    ),
  )
  .map(([submittedCode, hint]) => ({ submittedCode, hint }));
