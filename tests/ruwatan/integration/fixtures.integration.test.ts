// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Integrasi runRuwatan() asli (gate1, gate2, scanner AST, diff, receipt) per fixture.
// KETERBATASAN: tidak ada browser headless (playwright/@vitest/browser) di repo dan jsdom
// tidak menjalankan skrip srcdoc. createSandboxSession diganti fake test-only
// (./fakeSession) yang mengeksekusi instruksi dengan `new Function`. Maka semantik iframe
// sandbox, CSP, dan timing nyata TIDAK terverifikasi di sini.
// Validates: Requirements 7.1, 7.2, 7.3, 8.4

import { describe, expect, it, vi } from 'vitest';
import { runRuwatan } from '@/lib/ruwatan';
import { missionFixtures } from '@/lib/ruwatan/fixtures';

vi.mock('@/lib/ruwatan/sandbox', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/ruwatan/sandbox')>();
  const fake = await import('./fakeSession');
  return { ...actual, createSandboxSession: async () => fake.createFakeSession() };
});

describe.each(missionFixtures.map((f) => [f.missionId, f] as const))('fixture %s', (_id, fixture) => {
  it('reference patch passes both gates, median < 200 ms over 20 runs', async () => {
    const times: number[] = [];
    for (let i = 0; i < 20; i++) {
      const t0 = performance.now();
      const result = await runRuwatan(fixture, fixture.referencePatch);
      times.push(performance.now() - t0);
      expect(result.gate1.passed, `gate1: ${result.gate1.reason}`).toBe(true);
      expect(result.gate2.passed, `gate2: ${result.gate2.reason}`).toBe(true);
      expect(result.receipt).not.toBeNull();
    }
    times.sort((a, b) => a - b);
    const median = (times[9] + times[10]) / 2;
    expect(median).toBeLessThan(200);
  });

  it('vulnerable source passes Gate 1 and fails Gate 2', async () => {
    const result = await runRuwatan(fixture, fixture.originalSource);
    expect(result.gate1.passed, `gate1: ${result.gate1.reason}`).toBe(true);
    expect(result.gate2.passed).toBe(false);
    expect(result.receipt).toBeNull();
  });

  // SKIPPED (Requirement 8.4): butuh origin opaque nyata dari iframe sandbox="allow-scripts".
  // jsdom tidak menjalankan srcdoc dan fake session tidak mengisolasi, sehingga akses
  // parent/top/document justru BERHASIL di sini. Jalankan ulang di browser headless
  // (mis. @vitest/browser + playwright) bila dependensi itu ditambahkan.
  it.skip('parent/top/document access from the frame is blocked and does not alter outcome (needs real browser)', () => {});
});
