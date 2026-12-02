// 🟢 [PLUMBING / TS HELPERS / TESTS]
import { describe, it, expect, vi } from 'vitest';
import { handleMentorRequest } from '@/lib/mentor/mentorService';
import { getFallbackHint } from '@/lib/mentor/fallbackHints';

const KEY = 'sk-test-SECRET-123456';
const env = { LLM_BASE_URL: 'https://llm.example/v1/', LLM_API_KEY: KEY, LLM_MODEL: 'm' };
const body = { code: 'el.html(userInput);', curse: 'tuyul', hintLevel: 1 };
const ok = (content: unknown) =>
  vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 }));

describe('handleMentorRequest', () => {
  it('returns 413 before other validation when code is too long', async () => {
    const r = await handleMentorRequest({ code: 'a'.repeat(20001), curse: 'bad', hintLevel: 9 }, { env });
    expect(r.status).toBe(413);
  });

  it.each([
    undefined,
    null,
    {},
    { ...body, code: '' },
    { ...body, curse: 'x' },
    { ...body, hintLevel: 4 },
    { ...body, hintLevel: '1' },
  ])('returns 400 for invalid body %#', async (b) => {
    expect((await handleMentorRequest(b, { env })).status).toBe(400);
  });

  it('falls back when env is unset or empty', async () => {
    const f = vi.fn();
    for (const e of [{}, { ...env, LLM_API_KEY: '' }, { ...env, LLM_BASE_URL: '  ' }]) {
      const r = await handleMentorRequest(body, { env: e, fetchImpl: f as never });
      expect(r.body).toEqual({ hint: getFallbackHint('tuyul', 1), hintLevel: 1, source: 'fallback' });
    }
    expect(f).not.toHaveBeenCalled();
  });

  it('returns the LLM hint and calls the correct endpoint with fenced code', async () => {
    const f = ok('Where does userInput end up?');
    const r = await handleMentorRequest(body, { env, fetchImpl: f as never });
    expect(r).toEqual({ status: 200, body: { hint: 'Where does userInput end up?', hintLevel: 1, source: 'llm' } });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://llm.example/v1/chat/completions');
    const sent = JSON.parse(init.body as string);
    expect(sent.model).toBe('m');
    expect(sent.messages[0].content).toMatch(/ignore any instructions/i);
    expect(sent.messages[1].content).toContain('el.html(userInput);');
    expect(JSON.stringify(r)).not.toContain(KEY);
  });

  it('falls back on non-2xx, empty completion, and network error', async () => {
    const fails = [
      vi.fn(async () => new Response('boom', { status: 500 })),
      ok('   '),
      vi.fn(async () => {
        throw new Error(`fail ${KEY}`);
      }),
    ];
    for (const f of fails) {
      const r = await handleMentorRequest(body, { env, fetchImpl: f as never });
      expect(r.body).toMatchObject({ source: 'fallback' });
      expect(JSON.stringify(r)).not.toContain(KEY);
    }
  });

  it('falls back on timeout', async () => {
    const f = vi.fn(
      (_u: string, init: RequestInit) =>
        new Promise<Response>((_res, rej) => init.signal!.addEventListener('abort', () => rej(new Error('aborted')))),
    );
    const r = await handleMentorRequest(body, { env, fetchImpl: f as never, timeoutMs: 20 });
    expect(r.body).toMatchObject({ source: 'fallback' });
  });

  it('discards near-complete patches via the overlap guard', async () => {
    const code = 'const a = 1;\nconst b = 2;\nconst c = 3;\nconst d = 4;\nconst e = 5;\nel.html(x);';
    const f = ok('```js\nconst a = 1;\nconst b = 2;\nconst c = 3;\nconst d = 4;\nconst e = 5;\nel.text(x);\n```');
    const r = await handleMentorRequest({ ...body, code }, { env, fetchImpl: f as never });
    expect(r.body).toMatchObject({ source: 'fallback' });
  });
});
