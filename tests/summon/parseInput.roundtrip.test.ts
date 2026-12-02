// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: summon-mode, Property 2: Repo URL round-trip
// **Validates: Requirements 1.7**
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { parseInput, formatRepoUrl } from '../../src/lib/summon/parseInput';

const nameChars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_.-'.split('');

/** Nama valid menurut `^[A-Za-z0-9_.-]+$`. */
const nameArb = fc.array(fc.constantFrom(...nameChars), { minLength: 1, maxLength: 39 }).map((c) => c.join(''));

/** Owner: bukan "." / "..". */
const ownerArb = nameArb.filter((s) => s !== '.' && s !== '..');

/** Repo: bukan "." / ".." dan tidak berakhiran ".git" (suffix dibuang parser). */
const repoArb = nameArb.filter((s) => s !== '.' && s !== '..' && !s.endsWith('.git'));

describe('Feature: summon-mode, Property 2: Repo URL round-trip', () => {
  it('parseInput(formatRepoUrl(owner, repo)) returns the same owner/repo as repo-url', () => {
    fc.assert(
      fc.property(ownerArb, repoArb, (owner, repo) => {
        expect(parseInput(formatRepoUrl(owner, repo))).toEqual({ kind: 'repo-url', owner, repo });
      }),
      { numRuns: 200 },
    );
  });
});
