// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: summon-mode, Property 19: Path segment encoding round-trips
// **Validates: Requirements 10.2**
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { fetchFileContent } from '@/lib/summon/githubClient';

const RESERVED = [' ', '#', '?', '%', '&', '+', 'é', 'ñ', '日本', '🔥', '%2F', '%25', '..a', 'a..'];

// Segmen logis: tanpa '/', bukan kosong, '.', atau '..' (ditolak by design).
const segment = fc
  .array(
    fc.oneof(
      fc.constantFrom(...RESERVED),
      fc.string({ minLength: 1, maxLength: 4, unit: 'grapheme' }).filter((s) => !s.includes('/')),
    ),
    { minLength: 1, maxLength: 5 },
  )
  .map((parts) => parts.join(''))
  .filter((s) => s !== '' && s !== '.' && s !== '..' && !s.includes('/'));

const pathArb = fc.array(segment, { minLength: 1, maxLength: 5 });

describe('Feature: summon-mode, Property 19: Path segment encoding round-trips', () => {
  it('percent-decoding each URL path segment recovers the original segments', async () => {
    await fc.assert(
      fc.asyncProperty(pathArb, async (segments) => {
        let captured = '';
        const fetchImpl = (async (url: string) => {
          captured = url;
          return new Response('{}', { status: 200 });
        }) as unknown as typeof fetch;

        await fetchFileContent('octo', 'repo', segments.join('/'), 'HEAD', {
          fetchImpl,
          token: 'x',
        });

        expect(captured).not.toBe('');
        // Query string tetap terpisah: tidak ada '?' atau '#' dari path yang bocor.
        const rawPath = captured.slice('https://api.github.com'.length);
        const [pathPart, query] = rawPath.split('?');
        expect(query).toBe('ref=HEAD');
        expect(pathPart.includes('#')).toBe(false);

        const prefix = '/repos/octo/repo/contents/';
        expect(pathPart.startsWith(prefix)).toBe(true);
        const decoded = pathPart
          .slice(prefix.length)
          .split('/')
          .map((s) => decodeURIComponent(s));
        expect(decoded).toEqual(segments);
      }),
      { numRuns: 200 },
    );
  });
});
