// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Property 7: klasifikasi Sandbox_Tag adalah fungsi total dan benar dari ekstensi.
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { classifySandboxTag } from '../../src/lib/summon/score';

const LIVE = ['js', 'jsx', 'ts', 'tsx', 'mjs', 'cjs'];
const OTHER = ['php', 'py', 'rb', 'java', 'go', 'html', 'json', 'md', 'txt', 'c', 'cs', 'phtml', 'jsonc', 'tsx2'];

const dirArb = fc.array(fc.stringMatching(/^[a-z0-9_-]{1,8}$/), { maxLength: 3 });
const nameArb = fc.stringMatching(/^[a-z0-9_-]{1,10}$/);
const pathOf = (dirs: string[], name: string, ext: string) => [...dirs, `${name}.${ext}`].join('/');

// Sumber tanpa pola jQuery agar hanya ekstensi yang menentukan.
const plainSourceArb = fc.stringMatching(/^[a-z0-9 =;\n]{0,60}$/);

describe('Feature: summon-mode, Property 7: Sandbox tag classification is a total, correct function of extension', () => {
  it('LIVE_SANDBOX for live extensions (any case), regardless of source', () => {
    // **Validates: Requirements 3.6, 3.7**
    fc.assert(
      fc.property(
        dirArb, nameArb, fc.constantFrom(...LIVE), fc.boolean(),
        fc.option(plainSourceArb, { nil: undefined }),
        (dirs, name, ext, upper, source) => {
          const e = upper ? ext.toUpperCase() : ext;
          expect(classifySandboxTag(pathOf(dirs, name, e), source)).toBe('LIVE_SANDBOX');
        },
      ),
      { numRuns: 100 },
    );
  });

  it('STATIC_RITUAL for any other extension when source has no jQuery usage', () => {
    // **Validates: Requirements 3.6, 3.7**
    fc.assert(
      fc.property(
        dirArb, nameArb, fc.constantFrom(...OTHER),
        fc.option(plainSourceArb, { nil: undefined }),
        (dirs, name, ext, source) => {
          expect(classifySandboxTag(pathOf(dirs, name, ext), source)).toBe('STATIC_RITUAL');
        },
      ),
      { numRuns: 100 },
    );
  });

  it('is total: always returns one of the two tags for arbitrary path and source', () => {
    // **Validates: Requirements 3.6, 3.7**
    fc.assert(
      fc.property(fc.string(), fc.option(fc.string(), { nil: undefined }), (path, source) => {
        expect(['LIVE_SANDBOX', 'STATIC_RITUAL']).toContain(classifySandboxTag(path, source));
      }),
      { numRuns: 100 },
    );
  });

  it('jQuery usage in source makes a non-JS extension LIVE_SANDBOX', () => {
    // **Validates: Requirements 3.6, 3.7**
    fc.assert(
      fc.property(dirArb, nameArb, fc.constantFrom(...OTHER), fc.constantFrom('$(', 'jQuery('), (dirs, name, ext, call) => {
        expect(classifySandboxTag(pathOf(dirs, name, ext), `${call}"#a").html(x)`)).toBe('LIVE_SANDBOX');
      }),
      { numRuns: 100 },
    );
  });
});
