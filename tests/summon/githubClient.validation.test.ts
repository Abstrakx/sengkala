// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: summon-mode, Property 18: GitHub request targeting and owner/repo validation
// **Validates: Requirements 10.1**
import { describe, it, expect, vi } from 'vitest';
import fc from 'fast-check';
import { fetchTree, fetchFileContent } from '@/lib/summon/githubClient';

const ALLOWED = /^[A-Za-z0-9_.-]+$/;
const CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_.-'.split('');

const validSegment = fc.array(fc.constantFrom(...CHARS), { minLength: 1, maxLength: 20 }).map((a) => a.join(''));
// Campuran: string bebas (oracle regex) dan string valid yang disisipi karakter terlarang.
const badChar = fc.constantFrom('/', '\\', ' ', '?', '#', '%', '@', ':', '\n', '\u0000', 'é', '\u202e', '@evil.com/');
const invalidSegment = fc.oneof(
  fc.constant(''),
  fc.string({ maxLength: 20 }).filter((s) => !ALLOWED.test(s)),
  fc
    .tuple(validSegment, badChar, validSegment)
    .map(([a, b, c]) => a + b + c),
);

function mockFetch() {
  return vi.fn(async (_url: unknown, _init?: unknown) =>
    new Response(JSON.stringify({ tree: [], truncated: false }), { status: 200 }),
  );
}

describe('Feature: summon-mode, Property 18: GitHub request targeting and owner/repo validation', () => {
  it('valid owner/repo: request host is exactly api.github.com', async () => {
    await fc.assert(
      fc.asyncProperty(validSegment, validSegment, async (owner, repo) => {
        const f = mockFetch();
        await fetchTree(owner, repo, { fetchImpl: f as unknown as typeof fetch });
        expect(f).toHaveBeenCalledTimes(1);
        const url = new URL(String(f.mock.calls[0][0]));
        expect(url.protocol).toBe('https:');
        expect(url.host).toBe('api.github.com');
        expect(url.pathname.startsWith('/repos/')).toBe(true);
      }),
      { numRuns: 100 },
    );
  });

  it('invalid owner or repo: rejected with zero network requests', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.oneof(
          fc.tuple(invalidSegment, validSegment),
          fc.tuple(validSegment, invalidSegment),
          fc.tuple(invalidSegment, invalidSegment),
        ),
        async ([owner, repo]) => {
          const f = mockFetch();
          const opts = { fetchImpl: f as unknown as typeof fetch };
          const tree = await fetchTree(owner, repo, opts);
          const file = await fetchFileContent(owner, repo, 'src/a.js', 'HEAD', opts);
          expect(tree.ok).toBe(false);
          expect(file.ok).toBe(false);
          expect(f).not.toHaveBeenCalled();
        },
      ),
      { numRuns: 100 },
    );
  });

  it('iff: accepted exactly when both strings match the allowlist (any string input)', async () => {
    await fc.assert(
      fc.asyncProperty(fc.string({ maxLength: 15 }), fc.string({ maxLength: 15 }), async (owner, repo) => {
        const f = mockFetch();
        await fetchTree(owner, repo, { fetchImpl: f as unknown as typeof fetch });
        const expected = ALLOWED.test(owner) && ALLOWED.test(repo);
        expect(f.mock.calls.length === 1).toBe(expected);
        if (expected) {
          expect(new URL(String(f.mock.calls[0][0])).host).toBe('api.github.com');
        }
      }),
      { numRuns: 200 },
    );
  });
});
