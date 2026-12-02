// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: summon-mode, Property 11: Secrets never leak into observable output
// **Validates: Requirements 6.2, 10.3**
//
// 🔴 [CRITICAL - SECURITY & SANDBOX]
// Memanggil handler POST asli (/api/summon dan /api/mentor) dengan GITHUB_TOKEN dan
// LLM_API_KEY acak, fetch upstream dipalsukan (sukses, error, non-2xx, dan body yang
// memantulkan secret). Secret tidak boleh muncul di body, header, atau console.*.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fc from 'fast-check';
import { inspect } from 'node:util';
import { POST as summonPOST } from '../../src/app/api/summon/route';
import { POST as mentorPOST } from '../../src/app/api/mentor/route';

const ENV_KEYS = ['GITHUB_TOKEN', 'LLM_API_KEY', 'LLM_BASE_URL', 'LLM_MODEL'] as const;
const alnum = (min: number, max: number) => fc.stringMatching(new RegExp(`^[A-Za-z0-9]{${min},${max}}$`));

// Bentuk secret realistis: token GitHub (ghp_/github_pat_) dan key LLM (sk-/hex panjang).
const githubTokenArb = fc.oneof(
  alnum(36, 40).map((s) => `ghp_${s}`),
  alnum(40, 60).map((s) => `github_pat_${s}`),
);
const llmKeyArb = fc.oneof(
  alnum(32, 48).map((s) => `sk-${s}`),
  fc.stringMatching(/^[0-9a-f]{40,64}$/),
);
const modelArb = fc.stringMatching(/^[a-z0-9-]{3,16}$/);
const hostArb = fc.stringMatching(/^[a-z]{3,10}$/).map((h) => `https://${h}.example/v1`);

type GhMode = 'ok' | 'http-500' | 'http-401' | 'rate-limit' | 'not-found' | 'throw';
type LlmMode = 'ok' | 'echo-key' | 'http-500' | 'http-401' | 'empty' | 'throw' | 'bad-json';
const ghModeArb = fc.constantFrom<GhMode>('ok', 'http-500', 'http-401', 'rate-limit', 'not-found', 'throw');
const llmModeArb = fc.constantFrom<LlmMode>('ok', 'echo-key', 'http-500', 'http-401', 'empty', 'throw', 'bad-json');

const SUMMON_INPUTS = [
  'https://github.com/octo/cat',
  'https://github.com/octo/cat/blob/main/src/app.js',
  'el.html(userInput);',
  '<?php system($_GET["c"]);',
  'not a url at all ???',
];

interface Secrets {
  gh: string;
  llm: string;
}

/** Fetch palsu: setiap error upstream sengaja memantulkan kedua secret. */
function installFetch(s: Secrets, gh: GhMode, llm: LlmMode) {
  const echo = `Bearer ${s.gh} key=${s.llm} ${s.gh} ${s.llm}`;
  const fake = vi.fn(async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    const echoHeaders = { 'x-echo': echo, 'content-type': 'text/plain' };
    if (url.startsWith('https://api.github.com/')) {
      if (gh === 'throw') throw new Error(`connect failed ${echo}\n    at fn (file.js:1:2)`);
      if (gh === 'http-500') return new Response(echo, { status: 500, headers: echoHeaders });
      if (gh === 'http-401') return new Response(echo, { status: 401, headers: echoHeaders });
      if (gh === 'not-found') return new Response(echo, { status: 404, headers: echoHeaders });
      if (gh === 'rate-limit') {
        return new Response(echo, {
          status: 403,
          headers: { ...echoHeaders, 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1900000000' },
        });
      }
      if (url.includes('/git/trees/')) {
        return Response.json({
          tree: [{ path: 'src/app.js', type: 'blob', size: 40 }],
          truncated: false,
        });
      }
      const content = Buffer.from('el.html(userInput);\n', 'utf8').toString('base64');
      return Response.json({ path: 'src/app.js', size: 20, content, encoding: 'base64' });
    }
    // Endpoint LLM.
    void init;
    if (llm === 'throw') throw new Error(`llm down ${echo}`);
    if (llm === 'http-500') return new Response(echo, { status: 500, headers: echoHeaders });
    if (llm === 'http-401') return new Response(echo, { status: 401, headers: echoHeaders });
    if (llm === 'bad-json') return new Response(`{ not json ${echo}`, { status: 200 });
    const content =
      llm === 'empty'
        ? '   '
        : llm === 'echo-key'
          ? `Think about where userInput goes. Debug: ${s.llm} / ${s.gh}`
          : 'Where does userInput end up in the DOM?';
    return Response.json({ choices: [{ message: { content } }] });
  });
  vi.stubGlobal('fetch', fake);
  return fake;
}

describe('Feature: summon-mode, Property 11: Secrets never leak into observable output', () => {
  const saved: Record<string, string | undefined> = {};
  let logged: string[] = [];

  beforeEach(() => {
    for (const k of ENV_KEYS) saved[k] = process.env[k];
    logged = [];
    for (const m of ['log', 'info', 'warn', 'error', 'debug', 'trace'] as const) {
      vi.spyOn(console, m).mockImplementation((...args: unknown[]) => {
        logged.push(args.map((a) => (typeof a === 'string' ? a : inspect(a, { depth: 6 }))).join(' '));
      });
    }
  });

  afterEach(() => {
    for (const k of ENV_KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  /** Gabungkan body, header, dan console menjadi satu string pengamatan. */
  async function observe(res: Response): Promise<string> {
    const headers = [...res.headers.entries()].map(([k, v]) => `${k}: ${v}`).join('\n');
    return `${await res.text()}\n${headers}\n${logged.join('\n')}`;
  }

  it('does not leak GITHUB_TOKEN or LLM_API_KEY through /api/summon', async () => {
    await fc.assert(
      fc.asyncProperty(
        githubTokenArb,
        llmKeyArb,
        ghModeArb,
        fc.constantFrom(...SUMMON_INPUTS),
        async (gh, llm, mode, input) => {
          logged = [];
          process.env.GITHUB_TOKEN = gh;
          process.env.LLM_API_KEY = llm;
          installFetch({ gh, llm }, mode, 'ok');
          const res = await summonPOST(
            new Request('http://localhost/api/summon', { method: 'POST', body: JSON.stringify({ input }) }),
          );
          const seen = await observe(res);
          expect(seen).not.toContain(gh);
          expect(seen).not.toContain(llm);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('does not leak secrets through /api/mentor', async () => {
    await fc.assert(
      fc.asyncProperty(
        githubTokenArb,
        llmKeyArb,
        llmModeArb,
        hostArb,
        modelArb,
        fc.constantFrom('tuyul', 'santet', 'banaspati', 'genderuwo'),
        fc.constantFrom(1, 2, 3),
        async (gh, llm, mode, host, model, curse, hintLevel) => {
          logged = [];
          process.env.GITHUB_TOKEN = gh;
          process.env.LLM_API_KEY = llm;
          process.env.LLM_BASE_URL = host;
          process.env.LLM_MODEL = model;
          installFetch({ gh, llm }, 'ok', mode);
          const res = await mentorPOST(
            new Request('http://localhost/api/mentor', {
              method: 'POST',
              body: JSON.stringify({ code: 'el.html(userInput);', curse, hintLevel }),
            }),
          );
          const seen = await observe(res);
          expect(seen).not.toContain(gh);
          expect(seen).not.toContain(llm);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('does not leak secrets on malformed or invalid requests', async () => {
    await fc.assert(
      fc.asyncProperty(githubTokenArb, llmKeyArb, fc.string({ maxLength: 40 }), async (gh, llm, junk) => {
        logged = [];
        process.env.GITHUB_TOKEN = gh;
        process.env.LLM_API_KEY = llm;
        installFetch({ gh, llm }, 'throw', 'throw');
        for (const post of [summonPOST, mentorPOST]) {
          const res = await post(new Request('http://localhost/x', { method: 'POST', body: junk }));
          const seen = await observe(res);
          expect(seen).not.toContain(gh);
          expect(seen).not.toContain(llm);
        }
      }),
      { numRuns: 100 },
    );
  });
});
