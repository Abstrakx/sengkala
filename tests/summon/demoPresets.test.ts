// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Feature: summon-mode, Property 10: Demo_Preset ranking is deterministic
import { describe, it, expect, vi, afterEach } from 'vitest';
import fc from 'fast-check';
import { DEMO_PRESETS, runDemoPreset } from '../../src/lib/summon/demoPresets';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Feature: summon-mode, Property 10: Demo_Preset ranking is deterministic', () => {
  /** **Validates: Requirements 5.5** */
  it('running the same preset twice yields deeply equal results', () => {
    fc.assert(
      fc.property(fc.constantFrom(...DEMO_PRESETS.map((p) => p.id)), (id) => {
        const first = runDemoPreset(id);
        const second = runDemoPreset(id);
        expect(first).not.toBeNull();
        expect(second).toEqual(first);
      }),
      { numRuns: 100 },
    );
  });
});

describe('Demo_Presets unit checks', () => {
  /** **Validates: Requirements 5.1** */
  it('has exactly 2 presets', () => {
    expect(DEMO_PRESETS).toHaveLength(2);
  });

  /** **Validates: Requirements 5.3** */
  it('represents both LIVE_SANDBOX and STATIC_RITUAL tags across presets', () => {
    const tags = new Set(
      DEMO_PRESETS.flatMap((p) => runDemoPreset(p.id)!.suspects.map((s) => s.tag)),
    );
    expect(tags.has('LIVE_SANDBOX')).toBe(true);
    expect(tags.has('STATIC_RITUAL')).toBe(true);
  });

  /** **Validates: Requirements 5.2** */
  it('never calls fetch when running presets', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    for (const p of DEMO_PRESETS) runDemoPreset(p.id);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  /** **Validates: Requirements 5.1** */
  it('labels contain no em dashes', () => {
    for (const p of DEMO_PRESETS) expect(p.label).not.toContain('\u2014');
  });
});
