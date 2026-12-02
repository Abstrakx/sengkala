// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Component tests untuk RuwatanPanel (Requirements 9.1-9.7). runRuwatan di-mock;
// Tailwind tidak diproses di jsdom, jadi warna diverifikasi lewat kelas token
// dan token tersebut dicocokkan dengan nilai hex di globals.css.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";

vi.mock("@/lib/ruwatan", async (importActual) => {
  const actual = await importActual<typeof import("@/lib/ruwatan")>();
  return { ...actual, runRuwatan: vi.fn() };
});

import { runRuwatan, SandboxCreationError } from "@/lib/ruwatan";
import type { GateResult, MissionFixture, RunRuwatanResult } from "@/lib/ruwatan";
import { RuwatanPanel } from "@/components/ruwatan/ruwatan-panel";

const mockRun = vi.mocked(runRuwatan);

const fixture: MissionFixture = {
  missionId: "m-test",
  cwe: "CWE-79",
  curse: "tuyul",
  language: "javascript",
  originalSource: "a",
  benignCases: [],
  exploitPayloads: [],
  referencePatch: "b",
};

const gate = (n: 1 | 2, over: Partial<GateResult> = {}): GateResult => ({
  gate: n,
  passed: true,
  reason: "ok",
  cases: [],
  evaluated: true,
  mode: "dynamic",
  ...over,
});

const success = (): RunRuwatanResult => ({
  gate1: gate(1),
  gate2: gate(2),
  diff: [
    { line: "old", marker: "removed" },
    { line: "new", marker: "added" },
  ],
  receipt: {
    missionId: "m-test",
    cwe: "CWE-79",
    gate1: gate(1),
    gate2: gate(2),
    timestamp: "2025-01-01T00:00:00.000Z",
    learnerCodeHash: "abc123",
  },
});

const perform = () => screen.getByRole("button", { name: /PERFORM/ });

beforeEach(() => mockRun.mockReset());
afterEach(cleanup);

describe("RuwatanPanel", () => {
  it("shows loading state and disables the control while running (9.1, 9.2)", async () => {
    let resolve!: (r: RunRuwatanResult) => void;
    mockRun.mockReturnValue(new Promise((r) => (resolve = r)));
    render(<RuwatanPanel fixture={fixture} learnerCode="x" />);
    expect(perform().hasAttribute("disabled")).toBe(false);

    fireEvent.click(perform());
    expect(screen.getByRole("status").textContent).toMatch(/Verifying/);
    expect(perform().hasAttribute("disabled")).toBe(true);
    expect(perform().getAttribute("aria-busy")).toBe("true");

    await act(async () => resolve(success()));
    expect(screen.queryByRole("status")).toBeNull();
    expect(perform().hasAttribute("disabled")).toBe(false);
  });

  it("renders gate failure reasons with the crimson token (9.3)", async () => {
    mockRun.mockResolvedValue({
      gate1: gate(1, { passed: false, reason: "no-functional-code" }),
      gate2: gate(2, { passed: false, evaluated: false, reason: "skipped" }),
      diff: null,
      receipt: null,
    });
    render(<RuwatanPanel fixture={fixture} learnerCode="" />);
    fireEvent.click(perform());
    const item = await screen.findByText(/GATE 1 FAILED: no-functional-code/);
    expect(item.className).toContain("text-crimson");
    expect(screen.queryByLabelText("Ruwatan complete")).toBeNull();
    const css = readFileSync(path.resolve(__dirname, "../../../src/app/globals.css"), "utf8");
    expect(css).toMatch(/--color-crimson:\s*#c83e2b/i);
  });

  it("styles diff and receipt with the jade token on success (9.4)", async () => {
    mockRun.mockResolvedValue(success());
    render(<RuwatanPanel fixture={fixture} learnerCode="x" />);
    fireEvent.click(perform());
    const section = await screen.findByLabelText("Ruwatan complete");
    expect(section.className).toContain("border-jade");
    expect(screen.getByText("new").parentElement!.className).toContain("border-jade");
    expect(screen.getByText("old").parentElement!.className).toContain("border-crimson");
    const receipt = screen.getByText(/"learnerCodeHash": "abc123"/);
    expect(receipt.className).toContain("text-jade-light");
    const css = readFileSync(path.resolve(__dirname, "../../../src/app/globals.css"), "utf8");
    expect(css).toMatch(/--color-jade:\s*#3b8c6e/i);
  });

  it("shows a sandbox creation error and retry starts a new run (9.5)", async () => {
    mockRun
      .mockRejectedValueOnce(new SandboxCreationError("secret internal detail"))
      .mockResolvedValueOnce(success());
    render(<RuwatanPanel fixture={fixture} learnerCode="x" />);
    fireEvent.click(perform());

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/sandbox frame could not be created/);
    expect(alert.textContent).not.toMatch(/secret internal detail/);

    fireEvent.click(screen.getByRole("button", { name: /RETRY/ }));
    await screen.findByLabelText("Ruwatan complete");
    expect(mockRun).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("labels results as static in Static Ritual mode (10.2)", async () => {
    mockRun.mockResolvedValue({
      gate1: gate(1, { mode: "static" }),
      gate2: gate(2, { mode: "static" }),
      diff: null,
      receipt: null,
    });
    render(<RuwatanPanel fixture={{ ...fixture, language: "php" }} learnerCode="x" />);
    fireEvent.click(perform());
    await waitFor(() => expect(screen.getAllByText(/\(static\)/).length).toBe(2));
  });

  it("defines the 2px #c99a49 focus-visible ring in globals.css (9.6, 9.7)", () => {
    const css = readFileSync(path.resolve(__dirname, "../../../src/app/globals.css"), "utf8");
    const rule = css.match(/:focus-visible\s*\{[^}]*\}/);
    expect(rule).not.toBeNull();
    expect(rule![0]).toMatch(/outline:\s*2px solid #c99a49/i);
  });
});
