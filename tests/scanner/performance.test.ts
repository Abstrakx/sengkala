// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Task 8.12: benchmark anggaran performa scan() (Requirement 1.3). Fixture ~500 baris,
// campuran kode rentan (4 kutukan) dan kode noise; median 20 run setelah warm-up <= 50 ms.

import { describe, expect, it } from "vitest";
import { scan } from "@/lib/scanner";

const BUDGET_MS = 50;
const RUNS = 20;
const TARGET_LINES = 500;

/** Satu blok rentan per kutukan + satu blok noise; `i` menjaga nama unik per blok. */
function block(i: number): string {
  switch (i % 5) {
    case 0:
      return [
        `function tuyul${i}() {`,
        `  const raw${i} = location.hash;`,
        `  const mid${i} = raw${i};`,
        `  const out${i} = mid${i};`,
        `  $("#box${i}").html(out${i});`,
        `}`,
      ].join("\n");
    case 1:
      return [
        `function santet${i}() {`,
        `  const code${i} = location.search;`,
        `  const run${i} = code${i};`,
        `  eval(run${i});`,
        `}`,
      ].join("\n");
    case 2:
      return [
        `function banaspati${i}(db, id${i}) {`,
        `  const q${i} = \`SELECT * FROM users WHERE id = \${id${i}}\`;`,
        `  return db.query(q${i});`,
        `}`,
      ].join("\n");
    case 3:
      return [
        `function merge${i}(target, source) {`,
        `  for (const key in source) {`,
        `    if (typeof source[key] === "object") {`,
        `      merge${i}(target[key], source[key]);`,
        `    } else {`,
        `      target[key] = source[key];`,
        `    }`,
        `  }`,
        `  return target;`,
        `}`,
      ].join("\n");
    default:
      return [
        `function noise${i}(items) {`,
        `  const total${i} = items.reduce((acc, n) => acc + n * 2, 0);`,
        `  const label${i} = "item-" + ${i};`,
        `  const copy${i} = items.map((n) => ({ value: n, label: label${i} }));`,
        `  if (total${i} > 100) {`,
        `    console.log(label${i}, total${i});`,
        `  }`,
        `  return copy${i}.filter((c) => c.value > 0);`,
        `}`,
      ].join("\n");
  }
}

function buildFixture(): string {
  const parts: string[] = [];
  let lines = 0;
  for (let i = 0; lines < TARGET_LINES; i++) {
    const b = block(i);
    parts.push(b);
    lines += b.split("\n").length;
  }
  return parts.join("\n");
}

describe("scan() performance budget (Requirement 1.3)", () => {
  it(`median of ${RUNS} runs on a ~${TARGET_LINES}-line fixture is <= ${BUDGET_MS} ms`, () => {
    const source = buildFixture();
    const lineCount = source.split("\n").length;
    expect(lineCount).toBeGreaterThanOrEqual(TARGET_LINES);
    expect(lineCount).toBeLessThan(TARGET_LINES + 15);

    // Warm-up: JIT dan cache modul tidak boleh dihitung.
    const warm = scan(source);
    expect(warm.warning).toBeNull();
    expect(warm.findings.length).toBeGreaterThan(0);

    const times: number[] = [];
    for (let r = 0; r < RUNS; r++) {
      const t0 = performance.now();
      scan(source);
      times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    const median = (times[RUNS / 2 - 1] + times[RUNS / 2]) / 2;

    console.log(
      `[perf] lines=${lineCount} findings=${warm.findings.length} median=${median.toFixed(2)}ms ` +
        `min=${times[0].toFixed(2)}ms max=${times[RUNS - 1].toFixed(2)}ms`,
    );
    expect(median).toBeLessThanOrEqual(BUDGET_MS);
  });
});
