// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: summon-mode, Property 16: Fallback_Hint corpus content invariants
// **Validates: Requirements 8.6, 8.7**
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { CURSE_KINDS, HINT_LEVELS, getFallbackHint } from '@/lib/mentor/fallbackHints';
import { exceedsOverlapThreshold } from '@/lib/mentor/overlap';
import { missionFixtures } from '@/lib/ruwatan/fixtures';
import type { CurseKind } from '@/lib/mentor/types';

const SAFE_TOKEN: Record<CurseKind, RegExp> = {
  tuyul: /\.text\(\)/,
  santet: /JSON\.parse\(\)/,
  banaspati: /parameterized query/i,
  genderuwo: /Object\.hasOwn/,
};

function vulnerableSource(curse: CurseKind): string {
  const fixture = missionFixtures.find((f) => f.curse === curse);
  if (!fixture) throw new Error(`no fixture for ${curse}`);
  return fixture.originalSource;
}

describe('Feature: summon-mode, Property 16: Fallback_Hint corpus content invariants', () => {
  it('has exactly 12 entries (4 curses x 3 levels)', () => {
    expect(CURSE_KINDS).toHaveLength(4);
    expect(HINT_LEVELS).toHaveLength(3);
    const all = CURSE_KINDS.flatMap((c) => HINT_LEVELS.map((l) => getFallbackHint(c, l)));
    expect(all).toHaveLength(12);
    for (const h of all) expect(h.trim().length).toBeGreaterThan(0);
  });

  it('holds content invariants for every (curse, level) entry', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...CURSE_KINDS),
        fc.constantFrom(...HINT_LEVELS),
        (curse, level) => {
          const hint = getFallbackHint(curse, level);

          // Tanpa em dash pada semua level.
          expect(hint).not.toContain('\u2014');

          if (level === 1 || level === 2) {
            // Tanpa file patch lengkap: bukan code fence dan di bawah ambang overlap.
            expect(hint).not.toContain('```');
            expect(exceedsOverlapThreshold(vulnerableSource(curse), hint)).toBe(false);
          }
          if (level === 2) {
            expect(hint.trim().endsWith('?')).toBe(true);
          }
          if (level === 3) {
            expect(hint).toMatch(SAFE_TOKEN[curse]);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it('also holds when iterating the full table exhaustively', () => {
    for (const curse of CURSE_KINDS) {
      for (const level of HINT_LEVELS) {
        const hint = getFallbackHint(curse, level);
        expect(hint).not.toContain('\u2014');
        if (level < 3) {
          expect(hint).not.toContain('```');
          expect(exceedsOverlapThreshold(vulnerableSource(curse), hint)).toBe(false);
        }
        if (level === 2) expect(hint.trim().endsWith('?')).toBe(true);
        if (level === 3) expect(hint).toMatch(SAFE_TOKEN[curse]);
      }
    }
  });
});
