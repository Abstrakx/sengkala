// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Property 6: batas, urutan, dan dominasi hasil rankCandidates.
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { rankCandidates } from '../../src/lib/summon/rank';
import { classifySandboxTag, extensionOf, scoreJsLike, scoreOther } from '../../src/lib/summon/score';
import { scoredCandidateListArb } from './generators';

// Oracle skor independen lewat scorer score.ts (bukan lewat rankCandidates).
function oracleScore(path: string, source: string): number {
  return classifySandboxTag(path, source) === 'LIVE_SANDBOX'
    ? scoreJsLike(source).score
    : scoreOther(source, extensionOf(path)).score;
}

describe('summon-mode rankCandidates', () => {
  // Feature: summon-mode, Property 6: Ranking bound, order, and dominance
  it('Feature: summon-mode, Property 6: Ranking bound, order, and dominance', () => {
    // **Validates: Requirements 3.4, 3.13**
    fc.assert(
      fc.property(scoredCandidateListArb, (files) => {
        const result = rankCandidates(files);

        // Batas: paling banyak 3, dan sebanyak min(3, n).
        expect(result.length).toBeLessThanOrEqual(3);
        expect(result.length).toBe(Math.min(3, files.length));

        // Urutan: skor non-increasing, seri path menaik.
        for (let i = 1; i < result.length; i++) {
          const a = result[i - 1];
          const b = result[i];
          expect(a.score).toBeGreaterThanOrEqual(b.score);
          if (a.score === b.score) expect(a.path < b.path).toBe(true);
        }

        // Skor yang dilaporkan cocok dengan oracle, dan hasil berasal dari input.
        const inputPaths = new Set(files.map((f) => f.path));
        for (const r of result) {
          expect(inputPaths.has(r.path)).toBe(true);
          const src = files.find((f) => f.path === r.path)!.source;
          expect(r.score).toBe(oracleScore(r.path, src));
        }

        // Dominasi: skor terpilih >= skor setiap kandidat yang tidak terpilih.
        const returned = new Set(result.map((r) => r.path));
        const minReturned = Math.min(...result.map((r) => r.score));
        for (const f of files) {
          if (returned.has(f.path)) continue;
          expect(minReturned).toBeGreaterThanOrEqual(oracleScore(f.path, f.source));
        }
      }),
      { numRuns: 100 },
    );
  });
});
