// 🔴 [CRITICAL - SECURITY & SANDBOX]
// Satu-satunya modul yang boleh memanggil https://api.github.com. Hanya server:
// GITHUB_TOKEN dibaca dari process.env dan tidak pernah dilog, dikembalikan,
// atau dimasukkan ke pesan error. Tidak ada eksekusi konten yang diambil.

import { sanitizeUpstreamError } from './sanitizeError';
import type { GitTreeEntry } from './types';

const GITHUB_API = 'https://api.github.com';
const REQUEST_TIMEOUT_MS = 10_000;
/** Allowlist owner/repo (Requirement 10.1). */
const SEGMENT_PATTERN = /^[A-Za-z0-9_.-]+$/;

export type GitHubErrorKind = 'not-found' | 'rate-limited' | 'network';

export interface GitHubError {
  kind: GitHubErrorKind;
  /** Sudah disanitasi, aman dikirim ke klien. */
  message: string;
  /** ISO timestamp, hanya untuk `rate-limited` bila GitHub menyediakannya. */
  resetAt?: string;
}

export type GitHubResult<T> = { ok: true; value: T } | { ok: false; error: GitHubError };

export interface GitHubTreeResult {
  entries: GitTreeEntry[];
  /** Diteruskan apa adanya dari GitHub (Requirement 2.5). */
  truncated: boolean;
}

export interface GitHubClientOptions {
  /** Hanya untuk test; default `globalThis.fetch`. */
  fetchImpl?: typeof fetch;
  /** Hanya untuk test; default `process.env.GITHUB_TOKEN`. */
  token?: string;
  timeoutMs?: number;
}

/** True bila owner dan repo lolos allowlist. */
export function isValidOwnerRepo(owner: string, repo: string): boolean {
  return SEGMENT_PATTERN.test(owner) && SEGMENT_PATTERN.test(repo);
}

/**
 * 🔴 Bangun URL request. Owner/repo divalidasi lebih dulu, lalu setiap segmen
 * path di-encode terpisah agar `#`, `?`, `%`, atau `..` tidak mengubah target.
 * Mengembalikan null bila input ditolak (tidak ada request yang dikirim).
 */
function buildUrl(owner: string, repo: string, tail: string): string | null {
  if (!isValidOwnerRepo(owner, repo)) return null;
  return `${GITHUB_API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${tail}`;
}

function encodePath(path: string): string | null {
  const segments = path.split('/');
  // Tolak segmen kosong dan traversal agar tidak keluar dari /contents/.
  if (segments.some((s) => s === '' || s === '.' || s === '..')) return null;
  return segments.map(encodeURIComponent).join('/');
}

function invalidTarget(): GitHubResult<never> {
  return { ok: false, error: { kind: 'not-found', message: 'Repository is missing or private.' } };
}

/**
 * 🔴 Kirim request ke GitHub dengan timeout 10 detik dan petakan status HTTP ke
 * `GitHubError`. Header Authorization hanya dipasang bila token tersedia.
 */
async function request(
  url: string,
  opts: GitHubClientOptions,
): Promise<GitHubResult<unknown>> {
  const doFetch = opts.fetchImpl ?? globalThis.fetch;
  const token = opts.token ?? process.env.GITHUB_TOKEN;
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? REQUEST_TIMEOUT_MS);

  try {
    const res = await doFetch(url, {
      method: 'GET',
      headers,
      signal: controller.signal,
      cache: 'no-store',
    });

    if (res.status === 404) {
      return {
        ok: false,
        error: { kind: 'not-found', message: 'Repository is missing or private.' },
      };
    }

    if (res.status === 403 || res.status === 429) {
      const remaining = res.headers.get('x-ratelimit-remaining');
      const exhausted = res.status === 429 || remaining === '0' || res.headers.has('retry-after');
      if (exhausted) {
        const error: GitHubError = {
          kind: 'rate-limited',
          message: 'GitHub rate limit reached. Try a Demo_Preset or retry later.',
        };
        const reset = Number(res.headers.get('x-ratelimit-reset'));
        if (Number.isFinite(reset) && reset > 0) {
          error.resetAt = new Date(reset * 1000).toISOString();
        }
        return { ok: false, error };
      }
      // 403 tanpa tanda rate limit: perlakukan sebagai repo tidak dapat diakses.
      return {
        ok: false,
        error: { kind: 'not-found', message: 'Repository is missing or private.' },
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        error: { kind: 'network', message: sanitizeUpstreamError(`GitHub responded with status ${res.status}.`) },
      };
    }

    return { ok: true, value: await res.json() };
  } catch (err) {
    // Abort (timeout) dan kegagalan jaringan sama-sama jadi `network`.
    const aborted = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      error: {
        kind: 'network',
        message: aborted
          ? 'GitHub request timed out.'
          : sanitizeUpstreamError(err instanceof Error ? err.message : 'Network error.'),
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Ambil tree repo: GET /repos/{owner}/{repo}/git/trees/HEAD?recursive=1.
 * `truncated` dari GitHub diteruskan tanpa diubah.
 */
export async function fetchTree(
  owner: string,
  repo: string,
  opts: GitHubClientOptions = {},
): Promise<GitHubResult<GitHubTreeResult>> {
  const url = buildUrl(owner, repo, 'git/trees/HEAD?recursive=1');
  if (!url) return invalidTarget();

  const res = await request(url, opts);
  if (!res.ok) return res;

  const body = res.value as { tree?: unknown; truncated?: unknown } | null;
  const raw = Array.isArray(body?.tree) ? (body.tree as Array<Record<string, unknown>>) : [];
  const entries: GitTreeEntry[] = [];
  for (const item of raw) {
    if (typeof item.path !== 'string') continue;
    if (item.type !== 'blob' && item.type !== 'tree') continue;
    const entry: GitTreeEntry = { path: item.path, type: item.type };
    if (typeof item.size === 'number') entry.size = item.size;
    entries.push(entry);
  }
  return { ok: true, value: { entries, truncated: body?.truncated === true } };
}

/**
 * Ambil isi satu file: GET /repos/{owner}/{repo}/contents/{path}?ref={ref}.
 * Konten base64 didekode menjadi teks UTF-8 (data tidak tepercaya, tidak dieksekusi).
 */
export async function fetchFileContent(
  owner: string,
  repo: string,
  path: string,
  ref = 'HEAD',
  opts: GitHubClientOptions = {},
): Promise<GitHubResult<string>> {
  const encodedPath = encodePath(path);
  if (!encodedPath) return invalidTarget();
  const url = buildUrl(owner, repo, `contents/${encodedPath}?ref=${encodeURIComponent(ref)}`);
  if (!url) return invalidTarget();

  const res = await request(url, opts);
  if (!res.ok) return res;

  const body = res.value as { content?: unknown; encoding?: unknown } | null;
  if (typeof body?.content !== 'string' || body.encoding !== 'base64') {
    return { ok: false, error: { kind: 'not-found', message: 'File content is unavailable.' } };
  }
  const text = Buffer.from(body.content.replace(/\s/g, ''), 'base64').toString('utf8');
  return { ok: true, value: text };
}
