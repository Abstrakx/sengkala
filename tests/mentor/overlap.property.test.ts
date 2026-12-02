// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: summon-mode, Property 13: Near-complete patch responses are discarded at every hint level
// **Validates: Requirements 7.4, 7.5**

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { getFallbackHint } from '@/lib/mentor/fallbackHints';
import { handleMentorRequest } from '@/lib/mentor/mentorService';
import { exceedsOverlapThreshold } from '@/lib/mentor/overlap';
import type { MentorSuccessResponse } from '@/lib/mentor/types';
import { curseKindArb, hintLevelArb, nearCompletePatchPairArb, partialHintPairArb } from '../summon/generators';

const env = { LLM_BASE_URL: 'https://llm.test/v1', LLM_API_KEY: 'test-key', LLM_MODEL: 'test-model' };

function llmReturning(content: string): typeof fetch {
  return (async () =>
    new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })) as typeof fetch;
}

describe('Feature: summon-mode, Property 13: Near-complete patch responses are discarded at every hint level', () => {
  it('exceedsOverlapThreshold is true for near-complete patches', () => {
    fc.assert(
      fc.property(nearCompletePatchPairArb, ({ submittedCode, hint }) => {
        expect(exceedsOverlapThreshold(submittedCode, hint)).toBe(true);
      }),
      { numRuns: 100 },
    );
  });

  it('exceedsOverlapThreshold is false for partial prose hints', () => {
    fc.assert(
      fc.property(partialHintPairArb, ({ submittedCode, hint }) => {
        expect(exceedsOverlapThreshold(submittedCode, hint)).toBe(false);
      }),
      { numRuns: 100 },
    );
  });

  it('handleMentorRequest falls back to the deterministic hint at every level', async () => {
    await fc.assert(
      fc.asyncProperty(nearCompletePatchPairArb, curseKindArb, hintLevelArb, async ({ submittedCode, hint }, curse, level) => {
        const result = await handleMentorRequest(
          { code: submittedCode, curse, hintLevel: level },
          { env, fetchImpl: llmReturning(hint) },
        );
        expect(result.status).toBe(200);
        const body = result.body as MentorSuccessResponse;
        expect(body.source).toBe('fallback');
        expect(body.hintLevel).toBe(level);
        expect(body.hint).toBe(getFallbackHint(curse, level));
      }),
      { numRuns: 100 },
    );
  });

  it('covers hint levels 1, 2 and 3 explicitly', async () => {
    const { submittedCode, hint } = fc.sample(nearCompletePatchPairArb, 1)[0];
    for (const level of [1, 2, 3] as const) {
      const result = await handleMentorRequest(
        { code: submittedCode, curse: 'tuyul', hintLevel: level },
        { env, fetchImpl: llmReturning(hint) },
      );
      const body = result.body as MentorSuccessResponse;
      expect(body.source).toBe('fallback');
      expect(body.hint).toBe(getFallbackHint('tuyul', level));
    }
  });
});
