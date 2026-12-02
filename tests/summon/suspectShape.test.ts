// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: summon-mode, Property 8: Suspect_File shape completeness
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { rankCandidates } from '../../src/lib/summon/rank';
import { scoredCandidateListArb } from './generators';

describe('Feature: summon-mode, Property 8: Suspect_File shape completeness', () => {
  /** **Validates: Requirements 3.5** */
  it('every ranked Suspect_File has path, numeric score, valid tag, curses array, and original source', () => {
    fc.assert(
      fc.property(scoredCandidateListArb, (candidates) => {
        const sourceByPath = new Map(candidates.map((c) => [c.path, c.source]));
        const result = rankCandidates(candidates);
        for (const s of result) {
          expect(typeof s.path).toBe('string');
          expect(s.path.length).toBeGreaterThan(0);
          expect(typeof s.score).toBe('number');
          expect(Number.isFinite(s.score)).toBe(true);
          expect(['LIVE_SANDBOX', 'STATIC_RITUAL']).toContain(s.tag);
          expect(Array.isArray(s.curses)).toBe(true);
          expect(sourceByPath.has(s.path)).toBe(true);
          expect(s.source).toBe(sourceByPath.get(s.path));
        }
      }),
      { numRuns: 100 },
    );
  });
});
