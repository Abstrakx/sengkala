// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: summon-mode, Property 9: Raw snippet scoring and tagging
// **Validates: Requirements 3.9**
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { summonService } from '../../src/lib/summon/summonService';
import { scoreJsLike, scoreOther } from '../../src/lib/summon/score';
import { scan } from '../../src/lib/scanner';
import { jsLikeSnippetArb, otherLangSnippetArb } from './generators';

/** Sertakan bagian dari kontrak: skor 0 dibuang service menjadi `no-curses-found`. */
async function run(code: string) {
  return summonService({ input: code });
}

describe('Property 9: Raw snippet scoring and tagging', () => {
  it('JS/TS snippets that parse use scoreJsLike and are tagged LIVE_SANDBOX', async () => {
    await fc.assert(
      fc.asyncProperty(jsLikeSnippetArb, async (code) => {
        // Prasyarat generator: snippet memang berhasil di-parse (warning null).
        expect(scan(code).warning).toBeNull();
        const expected = scoreJsLike(code);
        const result = await run(code);

        if (expected.score > 0) {
          expect(result.status).toBe(200);
          const body = result.body as { suspects: Array<{ score: number; tag: string; curses: unknown }> };
          expect(body.suspects).toHaveLength(1);
          expect(body.suspects[0].tag).toBe('LIVE_SANDBOX');
          expect(body.suspects[0].score).toBe(expected.score);
          expect(body.suspects[0].curses).toEqual(expected.curses);
        } else {
          expect((result.body as { error?: string }).error).toBe('no-curses-found');
        }
      }),
      { numRuns: 100 },
    );
  });

  it('non-JS snippets use scoreOther and are tagged STATIC_RITUAL', async () => {
    await fc.assert(
      fc.asyncProperty(otherLangSnippetArb, async (code) => {
        expect(scan(code).warning).not.toBeNull();
        const expected = scoreOther(code, '');
        const result = await run(code);

        if (expected.score > 0) {
          expect(result.status).toBe(200);
          const body = result.body as { suspects: Array<{ score: number; tag: string; curses: unknown }> };
          expect(body.suspects).toHaveLength(1);
          expect(body.suspects[0].tag).toBe('STATIC_RITUAL');
          expect(body.suspects[0].score).toBe(expected.score);
          expect(body.suspects[0].curses).toEqual(expected.curses);
        } else {
          expect((result.body as { error?: string }).error).toBe('no-curses-found');
        }
      }),
      { numRuns: 100 },
    );
  });

  it('dangerous snippets of each kind produce a positive score (generators are meaningful)', async () => {
    const dangerousJs = 'const a = location.hash;\ndocument.body.innerHTML = a;';
    const dangerousPhp = '<?php\n$a = $_GET[\'x\'];\neval($a);';
    const js = await run(dangerousJs);
    const php = await run(dangerousPhp);
    expect(js.status).toBe(200);
    expect(php.status).toBe(200);
    expect((js.body as { suspects: Array<{ tag: string }> }).suspects[0].tag).toBe('LIVE_SANDBOX');
    expect((php.body as { suspects: Array<{ tag: string }> }).suspects[0].tag).toBe('STATIC_RITUAL');
  });
});
