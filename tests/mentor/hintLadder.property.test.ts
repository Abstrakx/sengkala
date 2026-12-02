// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: summon-mode, Property 14: Hint ladder sequencing is enforced for any request sequence
// **Validates: Requirements 7.6, 7.7**

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  createHintLadderState,
  getNextHintLevel,
  getShownLevel,
  hintLadderReducer,
  isNextHintEnabled,
  resolveRequestLevel,
  type HintLadderState,
} from '@/lib/mentor/hintLadder';
import type { HintLevel } from '@/lib/mentor/types';

type Step =
  | { kind: 'request'; path: string; level: HintLevel }
  | { kind: 'complete'; path: string; outcome: 'displayed' | 'failed' }
  | { kind: 'rawDisplayed'; path: string; level: HintLevel };

const pathArb = fc.constantFrom('a.js', 'src/b.php', 'c/d.py');
const levelArb = fc.constantFrom<HintLevel>(1, 2, 3);

const stepArb: fc.Arbitrary<Step> = fc.oneof(
  { weight: 4, arbitrary: fc.record({ kind: fc.constant('request' as const), path: pathArb, level: levelArb }) },
  {
    weight: 3,
    arbitrary: fc.record({
      kind: fc.constant('complete' as const),
      path: pathArb,
      outcome: fc.constantFrom('displayed' as const, 'failed' as const),
    }),
  },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant('rawDisplayed' as const), path: pathArb, level: levelArb }) },
);

const PATHS = ['a.js', 'src/b.php', 'c/d.py'];

describe('Feature: summon-mode, Property 14: Hint ladder sequencing is enforced for any request sequence', () => {
  it('never skips levels, resolves N>1 to the lowest unshown level, and gates the next-hint control', () => {
    fc.assert(
      fc.property(fc.array(stepArb, { minLength: 1, maxLength: 60 }), (steps) => {
        let state: HintLadderState = createHintLadderState();

        for (const step of steps) {
          const prev = state;
          const shownBefore = getShownLevel(prev, step.path);

          if (step.kind === 'request') {
            const resolved = resolveRequestLevel(prev, step.path, step.level);
            const wasPending = Object.hasOwn(prev.pending, step.path);
            state = hintLadderReducer(prev, { type: 'request', path: step.path, level: step.level });

            // Requirement 7.6: level N>1 before N-1 shown resolves to the lowest unshown level.
            if (step.level > shownBefore + 1) expect(resolved).toBe(shownBefore + 1);
            expect(resolved).toBeLessThanOrEqual(Math.max(step.level, 1));
            expect(resolved).toBeLessThanOrEqual(shownBefore + 1);

            if (wasPending) {
              expect(state).toBe(prev);
            } else {
              expect(state.pending[step.path]).toBe(resolved);
            }
          } else if (step.kind === 'complete') {
            const pending = Object.hasOwn(prev.pending, step.path) ? prev.pending[step.path] : undefined;
            if (pending === undefined) continue;
            state =
              step.outcome === 'displayed'
                ? hintLadderReducer(prev, { type: 'displayed', path: step.path, level: pending })
                : hintLadderReducer(prev, { type: 'failed', path: step.path });
          } else {
            state = hintLadderReducer(prev, { type: 'displayed', path: step.path, level: step.level });
          }

          for (const p of PATHS) {
            const before = getShownLevel(prev, p);
            const after = getShownLevel(state, p);
            // Levels never skipped and never regress; at most one step per transition.
            expect(after).toBeGreaterThanOrEqual(before);
            expect(after - before).toBeLessThanOrEqual(1);
            expect(after).toBeLessThanOrEqual(3);

            // Requirement 7.7: next-hint enabled only after a hint is displayed, with nothing pending.
            const pendingNow = Object.hasOwn(state.pending, p);
            const enabled = isNextHintEnabled(state, p);
            expect(enabled).toBe(after >= 1 && after < 3 && !pendingNow);
            expect(getNextHintLevel(state, p)).toBe(enabled ? after + 1 : null);
          }
        }
      }),
      { numRuns: 200 },
    );
  });
});
