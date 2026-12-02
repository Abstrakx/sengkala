// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Property 5: skor JS-like mengikuti scan() (oracle), skor heuristik mengikuti pola berbahaya.
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { scan } from '../../src/lib/scanner';
import { scoreJsLike, scoreOther } from '../../src/lib/summon/score';
import { jsLikeSnippetArb, otherLangSnippetArb } from './generators';

// Sumber JS/TS: snippet nyata, snippet terpotong (memicu parse warning), dan string acak.
const jsSourceArb = fc.oneof(
  { arbitrary: jsLikeSnippetArb, weight: 5 },
  { arbitrary: jsLikeSnippetArb.chain((s) => fc.nat({ max: s.length }).map((n) => s.slice(0, n))), weight: 2 },
  { arbitrary: jsLikeSnippetArb.map((s) => `${s}\n${s}`), weight: 1 },
  { arbitrary: fc.string({ maxLength: 120 }), weight: 1 },
);

// Oracle independen untuk tabel pola Requirement 3.3 (pola yang dipakai generator).
const ORACLE: Record<string, RegExp[]> = {
  php: [/\beval\s*\(/, /\bunserialize\s*\(/, /\b(?:exec|shell_exec|passthru|popen|proc_open|system)\s*\(/],
  py: [/\b(?:eval|exec)\s*\(/, /\bpickle\.loads?\s*\(/, /\bos\.(?:system|popen)\s*\(/, /\byaml\.load\s*\(/],
};
const hasDangerous = (src: string, ext: string) => ORACLE[ext].some((re) => re.test(src));

const otherCaseArb = fc.oneof(
  { arbitrary: otherLangSnippetArb, weight: 5 },
  { arbitrary: fc.string({ maxLength: 120 }), weight: 1 },
  {
    arbitrary: fc.tuple(otherLangSnippetArb, fc.constantFrom('eval(x)', 'yaml.load(f)', 'safe = 1')).map(([a, b]) => `${a}\n${b}`),
    weight: 2,
  },
);

describe('Feature: summon-mode, Property 5: JS-like and heuristic scores reflect detected curses', () => {
  it('scoreJsLike score > 0 iff scan() has findings; curses are the distinct finding curses', () => {
    // **Validates: Requirements 3.2, 3.3**
    fc.assert(
      fc.property(jsSourceArb, (source) => {
        const result = scan(source);
        const r = scoreJsLike(source);
        if (result.warning !== null) {
          expect(r.score).toBe(0);
          expect(r.curses).toEqual([]);
          return;
        }
        expect(r.score > 0).toBe(result.findings.length > 0);
        expect(r.curses).toEqual([...new Set(result.findings.map((f) => f.curse))]);
      }),
      { numRuns: 200 },
    );
  });

  it('scoreOther score > 0 iff source contains a dangerous pattern for the extension', () => {
    // **Validates: Requirements 3.2, 3.3**
    fc.assert(
      fc.property(otherCaseArb, fc.constantFrom('php', 'py'), (source, ext) => {
        const r = scoreOther(source, ext);
        expect(r.score > 0).toBe(hasDangerous(source, ext));
        expect(r.curses.length > 0).toBe(r.score > 0);
      }),
      { numRuns: 200 },
    );
  });
});
