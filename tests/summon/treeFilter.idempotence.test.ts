// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Property 4: Tree_Filter idempoten.
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { filterTree } from '../../src/lib/summon/treeFilter';
import { gitTreeEntriesArb } from './generators';

describe('Feature: summon-mode, Property 4: Tree_Filter is idempotent', () => {
  it('filterTree(filterTree(x)) deep-equals filterTree(x)', () => {
    // **Validates: Requirements 2.9**
    fc.assert(
      fc.property(gitTreeEntriesArb, (entries) => {
        const once = filterTree(entries);
        const twice = filterTree(once);
        expect(twice).toEqual(once);
      }),
      { numRuns: 200 },
    );
  });
});
