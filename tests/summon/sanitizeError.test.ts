// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: summon-mode, Property 20: Upstream error sanitization
// **Validates: Requirements 10.4**
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { sanitizeUpstreamError } from '@/lib/summon/sanitizeError';

const ALNUM = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('');
const alnum = (min: number, max: number) =>
  fc.array(fc.constantFrom(...ALNUM), { minLength: min, maxLength: max }).map((a) => a.join(''));

// Token palsu: bearer token, kunci sk-..., token GitHub ghp_...
const fakeBearer = alnum(20, 48).map((t) => ({ secret: t, text: `Bearer ${t}` }));
const fakeSk = alnum(20, 48).map((t) => ({ secret: `sk-${t}`, text: `sk-${t}` }));
const fakeGhp = alnum(36, 40).map((t) => ({ secret: `ghp_${t}`, text: `ghp_${t}` }));
const fakeSecret = fc.oneof(fakeBearer, fakeSk, fakeGhp);

const messageWord = fc.constantFrom(
  'Request failed', 'Bad credentials', 'Unauthorized', 'upstream error', 'status 401', 'timeout',
);

const stackFrame = fc
  .tuple(alnum(3, 10), alnum(3, 10), fc.nat(500), fc.nat(80))
  .map(([fn, file, l, c]) => `    at ${fn} (/srv/${file}.js:${l}:${c})`);

const stackTrace = fc.array(stackFrame, { minLength: 1, maxLength: 6 });

describe('Feature: summon-mode, Property 20: Upstream error sanitization', () => {
  it('removes secrets and stack traces and returns a single line', () => {
    fc.assert(
      fc.property(
        messageWord,
        fakeSecret,
        stackTrace,
        fc.constantFrom('\n', '\r\n'),
        fc.boolean(),
        (msg, secret, frames, nl, secretOnSecondLine) => {
          const head = secretOnSecondLine ? msg : `${msg}: ${secret.text}`;
          const body = secretOnSecondLine ? [`${secret.text}`, ...frames] : frames;
          const raw = [`Error: ${head}`, ...body].join(nl);
          const out = sanitizeUpstreamError(raw);
          expect(out).not.toContain(secret.secret);
          expect(out).not.toMatch(/[\r\n]/);
          expect(out).not.toMatch(/\bat\s+\S+\s*\(/);
          expect(out.length).toBeGreaterThan(0);
        },
      ),
      { numRuns: 200 },
    );
  });

  it('sanitizes Error instances and non-string inputs to a single line', () => {
    fc.assert(
      fc.property(fakeSecret, stackTrace, (secret, frames) => {
        const err = new Error(`failed with ${secret.text}\n${frames.join('\n')}`);
        const out = sanitizeUpstreamError(err);
        expect(out).not.toContain(secret.secret);
        expect(out).not.toMatch(/[\r\n]/);
        expect(sanitizeUpstreamError(undefined)).not.toMatch(/[\r\n]/);
      }),
      { numRuns: 100 },
    );
  });
});
