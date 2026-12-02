// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Property 3: output Tree_Filter adalah subset valid dan bebas Excluded_Path.
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { filterTree } from '../../src/lib/summon/treeFilter';
import { gitTreeEntriesArb, MIN_BLOB_SIZE, MAX_BLOB_SIZE } from './generators';

// Oracle independen dari implementasi: definisi Excluded_Path menurut requirements.
const LOCKFILES = ['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'composer.lock', 'pipfile.lock', 'poetry.lock'];
const BINARY_EXT = /\.(png|jpe?g|gif|woff2?|ttf|otf|eot|zip|tar|gz|exe|dll|so|mp3|mp4|wav|pdf)$/i;

function isExcluded(path: string): boolean {
  const segs = path.toLowerCase().split('/');
  const base = segs[segs.length - 1];
  return (
    segs.includes('node_modules') ||
    LOCKFILES.includes(base) ||
    base.endsWith('.min.js') ||
    BINARY_EXT.test(base)
  );
}

describe('Feature: summon-mode, Property 3: Tree_Filter output is a valid, excluded-path-free subset', () => {
  it('output is a subset, only sized blobs, and contains no Excluded_Path', () => {
    // **Validates: Requirements 2.3, 2.4, 2.10**
    fc.assert(
      fc.property(gitTreeEntriesArb, (entries) => {
        const snapshot = JSON.stringify(entries);
        const out = filterTree(entries);

        // Subset: setiap entri output ada di input.
        for (const e of out) expect(entries).toContain(e);
        expect(out.length).toBeLessThanOrEqual(entries.length);

        for (const e of out) {
          expect(e.type).toBe('blob');
          expect(e.size).toBeGreaterThanOrEqual(MIN_BLOB_SIZE);
          expect(e.size).toBeLessThanOrEqual(MAX_BLOB_SIZE);
          expect(isExcluded(e.path)).toBe(false);
        }

        // Kelengkapan: entri input yang memenuhi semua syarat tidak boleh hilang.
        const expected = entries.filter(
          (e) =>
            e.type === 'blob' &&
            typeof e.size === 'number' &&
            e.size >= MIN_BLOB_SIZE &&
            e.size <= MAX_BLOB_SIZE &&
            !isExcluded(e.path),
        );
        expect(out).toEqual(expected);

        // Input tidak dimutasi.
        expect(JSON.stringify(entries)).toBe(snapshot);
      }),
      { numRuns: 200 },
    );
  });
});
