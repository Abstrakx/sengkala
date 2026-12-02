// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: summon-mode, Property 15: Fallback_Hint determinism
// **Validates: Requirements 8.3, 8.4**

import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { CURSE_KINDS, HINT_LEVELS, getFallbackHint } from '../../src/lib/mentor/fallbackHints';
import { handleMentorRequest } from '../../src/lib/mentor/mentorService';

const curseArb = fc.constantFrom(...CURSE_KINDS);
const levelArb = fc.constantFrom(...HINT_LEVELS);
const codeArb = fc.string({ minLength: 1, maxLength: 200 }).filter((s) => s.trim().length > 0);

const LLM_ENV = { LLM_BASE_URL: 'https://llm.test/v1', LLM_API_KEY: 'k', LLM_MODEL: 'm' };

const failureArb = fc.oneof(
  fc.constantFrom(400, 401, 403, 404, 429, 500, 502, 503).map((status) => ({ kind: 'status' as const, status })),
  fc.constantFrom('', '   ', '\n').map((content) => ({ kind: 'empty' as const, content })),
);

type Failure = { kind: 'status'; status: number } | { kind: 'empty'; content: string };

function mockFetch(f: Failure): typeof fetch {
  return (async () => {
    if (f.kind === 'status') return new Response('{}', { status: f.status });
    return new Response(JSON.stringify({ choices: [{ message: { content: f.content } }] }), { status: 200 });
  }) as typeof fetch;
}

describe('Feature: summon-mode, Property 15: Fallback_Hint determinism', () => {
  it('getFallbackHint returns identical text on repeated calls', () => {
    fc.assert(
      fc.property(curseArb, levelArb, (curse, level) => {
        expect(getFallbackHint(curse, level)).toBe(getFallbackHint(curse, level));
      }),
      { numRuns: 100 },
    );
  });

  it('handleMentorRequest with LLM env unset returns identical fallback responses', async () => {
    await fc.assert(
      fc.asyncProperty(codeArb, curseArb, levelArb, fc.integer({ min: 2, max: 4 }), async (code, curse, hintLevel, n) => {
        const results = [];
        for (let i = 0; i < n; i++) results.push(await handleMentorRequest({ code, curse, hintLevel }, { env: {} }));
        for (const r of results) {
          expect(r).toEqual(results[0]);
          expect(r.status).toBe(200);
          expect(r.body).toEqual({ hint: getFallbackHint(curse, hintLevel), hintLevel, source: 'fallback' });
        }
      }),
      { numRuns: 100 },
    );
  });

  it('handleMentorRequest returns identical fallback for repeated non-2xx or empty completions', async () => {
    await fc.assert(
      fc.asyncProperty(
        codeArb,
        curseArb,
        levelArb,
        fc.array(failureArb, { minLength: 2, maxLength: 5 }),
        async (code, curse, hintLevel, failures) => {
          const results = [];
          for (const f of failures) {
            results.push(
              await handleMentorRequest({ code, curse, hintLevel }, { env: LLM_ENV, fetchImpl: mockFetch(f) }),
            );
          }
          for (const r of results) {
            expect(r).toEqual(results[0]);
            expect(r.status).toBe(200);
            expect(r.body).toEqual({ hint: getFallbackHint(curse, hintLevel), hintLevel, source: 'fallback' });
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
