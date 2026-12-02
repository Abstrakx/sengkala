// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: summon-mode, Property 12: Mentor request validation
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { handleMentorRequest } from '@/lib/mentor/mentorService';
import { POST } from '@/app/api/mentor/route';
import { invalidMentorRequestBodyArb, mentorRequestBodyArb } from '../summon/generators';

// Env kosong: tidak ada panggilan jaringan, valid body jatuh ke fallback 200.
const NO_LLM = { env: {} };

// Generator valid bisa menghasilkan kode whitespace-only, yang memang ditolak (non-empty wajib).
const isNonEmptyCode = (b: { code: string }) => b.code.trim().length > 0;

// Body invalid yang kebetulan valid (mis. record dengan code string non-kosong dan semua field sah) tidak ada,
// tetapi `{code, curse}` tanpa hintLevel selalu invalid, jadi semua sampel harus 400.
describe('Feature: summon-mode, Property 12: Mentor request validation', () => {
  it('valid bodies return 200 (service)', async () => {
    await fc.assert(
      fc.asyncProperty(mentorRequestBodyArb.filter(isNonEmptyCode), async (body) => {
        const res = await handleMentorRequest(body, NO_LLM);
        expect(res.status).toBe(200);
      }),
      { numRuns: 100 },
    );
  });

  it('invalid bodies return 400 (service)', async () => {
    await fc.assert(
      fc.asyncProperty(invalidMentorRequestBodyArb, async (body) => {
        const res = await handleMentorRequest(body, NO_LLM);
        expect(res.status).toBe(400);
      }),
      { numRuns: 100 },
    );
  });

  it('route: 400 iff malformed/invalid, 200 for valid', async () => {
    const post = (raw: string) =>
      POST(new Request('http://localhost/api/mentor', { method: 'POST', body: raw }));
    const envKeys = ['LLM_BASE_URL', 'LLM_API_KEY', 'LLM_MODEL'] as const;
    const saved = envKeys.map((k) => process.env[k]);
    envKeys.forEach((k) => delete process.env[k]);
    try {
      await fc.assert(
        fc.asyncProperty(
          fc.oneof(
            mentorRequestBodyArb.filter(isNonEmptyCode).map((b) => ({ raw: JSON.stringify(b), ok: true })),
            invalidMentorRequestBodyArb.map((b) => ({ raw: JSON.stringify(b), ok: false })),
            fc.constantFrom('{', 'not json', '').map((raw) => ({ raw, ok: false })),
          ),
          async ({ raw, ok }) => {
            const res = await post(raw);
            expect(res.status).toBe(ok ? 200 : 400);
          },
        ),
        { numRuns: 100 },
      );
    } finally {
      envKeys.forEach((k, i) => {
        if (saved[i] === undefined) delete process.env[k];
        else process.env[k] = saved[i];
      });
    }
  });
});
