// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Unit test githubClient dengan fetch yang di-mock (tanpa GitHub API live).
// Validates: Requirements 2.1, 2.2, 2.5, 2.6, 2.7, 2.8

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchTree } from '@/lib/summon/githubClient';

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

describe('githubClient.fetchTree', () => {
  beforeEach(() => {
    vi.stubEnv('GITHUB_TOKEN', '');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('requests the recursive HEAD tree with GitHub API headers (Req 2.1)', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ tree: [], truncated: false }));
    await fetchTree('octo', 'repo', { fetchImpl });

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://api.github.com/repos/octo/repo/git/trees/HEAD?recursive=1');
    expect(init.method).toBe('GET');
    expect(init.headers.Accept).toBe('application/vnd.github+json');
    expect(init.headers['X-GitHub-Api-Version']).toBe('2022-11-28');
  });

  it('omits Authorization without a token (Req 2.2)', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ tree: [] }));
    await fetchTree('octo', 'repo', { fetchImpl });
    expect(fetchImpl.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });

  it('sends a Bearer token when provided or set in env (Req 2.2)', async () => {
    const fetchImpl = vi.fn().mockImplementation(async () => jsonResponse({ tree: [] }));
    await fetchTree('octo', 'repo', { fetchImpl, token: 'ghp_test' });
    expect(fetchImpl.mock.calls[0][1].headers.Authorization).toBe('Bearer ghp_test');

    vi.stubEnv('GITHUB_TOKEN', 'ghp_env');
    await fetchTree('octo', 'repo', { fetchImpl });
    expect(fetchImpl.mock.calls[1][1].headers.Authorization).toBe('Bearer ghp_env');
  });

  it('maps 404 to not-found (Req 2.6)', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ message: 'Not Found' }, 404));
    const res = await fetchTree('octo', 'repo', { fetchImpl });
    expect(res).toEqual({
      ok: false,
      error: { kind: 'not-found', message: 'Repository is missing or private.' },
    });
  });

  it.each([403, 429])('maps %i to rate-limited with resetAt from header (Req 2.7)', async (status) => {
    const reset = 1_900_000_000;
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse({}, status, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset) }),
    );
    const res = await fetchTree('octo', 'repo', { fetchImpl });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.kind).toBe('rate-limited');
      expect(res.error.resetAt).toBe(new Date(reset * 1000).toISOString());
    }
  });

  it.each([403, 429])('maps %i to rate-limited without resetAt when header is absent (Req 2.7)', async (status) => {
    const headers: Record<string, string> = status === 403 ? { 'x-ratelimit-remaining': '0' } : {};
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({}, status, headers));
    const res = await fetchTree('octo', 'repo', { fetchImpl });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.kind).toBe('rate-limited');
      expect(res.error.resetAt).toBeUndefined();
    }
  });

  it('aborts after 10 seconds and reports a network error (Req 2.8)', async () => {
    vi.useFakeTimers();
    const fetchImpl = vi.fn().mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => {
            const e = new Error('aborted');
            e.name = 'AbortError';
            reject(e);
          });
        }),
    );

    const pending = fetchTree('octo', 'repo', { fetchImpl });
    await vi.advanceTimersByTimeAsync(9_999);
    expect(fetchImpl.mock.calls[0][1].signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    const res = await pending;
    expect(fetchImpl.mock.calls[0][1].signal.aborted).toBe(true);
    expect(res).toEqual({ ok: false, error: { kind: 'network', message: 'GitHub request timed out.' } });
  });

  it('passes truncated through unchanged (Req 2.5)', async () => {
    const tree = [{ path: 'a.js', type: 'blob', size: 3 }];
    const truncatedFetch = vi.fn().mockResolvedValue(jsonResponse({ tree, truncated: true }));
    const full = vi.fn().mockResolvedValue(jsonResponse({ tree, truncated: false }));

    const a = await fetchTree('octo', 'repo', { fetchImpl: truncatedFetch });
    const b = await fetchTree('octo', 'repo', { fetchImpl: full });

    expect(a.ok && a.value.truncated).toBe(true);
    expect(a.ok && a.value.entries).toEqual([{ path: 'a.js', type: 'blob', size: 3 }]);
    expect(b.ok && b.value.truncated).toBe(false);
  });
});
