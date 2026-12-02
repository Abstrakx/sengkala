// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: summon-mode, Property 1: Input classification covers all branches correctly
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { parseInput } from '../../src/lib/summon/parseInput';
import {
  githubRepoUrlArb,
  githubFileUrlArb,
  nonGithubUrlArb,
  githubUrlMissingPartsArb,
  jsLikeSnippetArb,
  otherLangSnippetArb,
} from './generators';

const RUNS = { numRuns: 100 };

/** Teks bukan URL: tidak diawali http(s):// atau github.com, tidak kosong. */
const rawTextArb: fc.Arbitrary<string> = fc.oneof(
  jsLikeSnippetArb,
  otherLangSnippetArb,
  fc
    .string({ minLength: 1, maxLength: 200 })
    .filter((s) => s.trim().length > 0 && !/^\s*(https?:\/\/|(www\.)?github\.com)/i.test(s)),
);

describe('Feature: summon-mode, Property 1: Input classification covers all branches correctly', () => {
  it('classifies repo URLs (trailing slash / .git variants) with exact owner/repo', () => {
    // **Validates: Requirements 1.1**
    fc.assert(
      fc.property(githubRepoUrlArb, ({ url, owner, repo }) => {
        expect(parseInput(url)).toEqual({ kind: 'repo-url', owner, repo });
      }),
      RUNS,
    );
  });

  it('classifies blob URLs as file-url with ref and path', () => {
    // **Validates: Requirements 1.2**
    fc.assert(
      fc.property(githubFileUrlArb, ({ url, owner, repo, ref, path }) => {
        expect(parseInput(url)).toEqual({ kind: 'file-url', owner, repo, ref, path });
      }),
      RUNS,
    );
  });

  it('classifies non-URL, non-blank text as raw-snippet preserving the code', () => {
    // **Validates: Requirements 1.3**
    fc.assert(
      fc.property(rawTextArb, (code) => {
        expect(parseInput(code)).toEqual({ kind: 'raw-snippet', code });
      }),
      RUNS,
    );
  });

  it('rejects non-github hosts as bad-host', () => {
    // **Validates: Requirements 1.5**
    fc.assert(
      fc.property(nonGithubUrlArb, (url) => {
        expect(parseInput(url)).toEqual({ kind: 'invalid', reason: 'bad-host' });
      }),
      RUNS,
    );
  });

  it('rejects github URLs missing owner or repo', () => {
    // **Validates: Requirements 1.5**
    fc.assert(
      fc.property(githubUrlMissingPartsArb, (url) => {
        expect(parseInput(url)).toEqual({ kind: 'invalid', reason: 'missing-owner-or-repo' });
      }),
      RUNS,
    );
  });
});
