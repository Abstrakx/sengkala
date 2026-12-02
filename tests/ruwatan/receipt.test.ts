// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Unit tests buildReceipt. **Validates: Requirements 6.2, 6.5**
import { describe, it, expect, vi, afterEach } from "vitest";
import { buildReceipt } from "@/lib/ruwatan/receipt";
import type { GateResult, MissionFixture } from "@/lib/ruwatan/types";

const fixture: MissionFixture = {
  missionId: "bab-01-tuyul",
  cwe: "CWE-79",
  curse: "tuyul",
  language: "javascript",
  originalSource: "",
  benignCases: [],
  exploitPayloads: [],
  referencePatch: "",
};

const gate1 = { passed: true } as unknown as GateResult;
const gate2 = { passed: true } as unknown as GateResult;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("buildReceipt", () => {
  it("fills missionId, cwe, gates, and known SHA-256 hash", async () => {
    const r = await buildReceipt(fixture, "abc", gate1, gate2);
    expect(r.missionId).toBe("bab-01-tuyul");
    expect(r.cwe).toBe("CWE-79");
    expect(r.gate1).toBe(gate1);
    expect(r.gate2).toBe(gate2);
    expect(r.learnerCodeHash).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("emits an ISO 8601 UTC timestamp", async () => {
    const r = await buildReceipt(fixture, "abc", gate1, gate2);
    expect(r.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(new Date(r.timestamp).toISOString()).toBe(r.timestamp);
  });

  it("throws a descriptive error when crypto.subtle is unavailable", async () => {
    vi.stubGlobal("crypto", {});
    await expect(buildReceipt(fixture, "abc", gate1, gate2)).rejects.toThrow(
      /crypto\.subtle is unavailable/,
    );
  });
});
