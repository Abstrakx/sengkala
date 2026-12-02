// @vitest-environment jsdom
// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Unit test UI Summon Mode: Loading/Error state, enam pesan error berbeda, tombol preset di
// samping error rate-limit/network, label offline ritual hint, panel STATIC_RITUAL tanpa kontrol
// eksekusi, handoff LIVE_SANDBOX ke runRuwatan, dan pemindaian em dash.
// Requirements 4.4, 5.4, 6.7, 8.5, 9.1, 9.2, 9.3, 9.5. runRuwatan di-mock; fetch di-stub.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

vi.mock("@/lib/ruwatan", async (importActual) => {
  const actual = await importActual<typeof import("@/lib/ruwatan")>();
  return { ...actual, runRuwatan: vi.fn() };
});

import { runRuwatan } from "@/lib/ruwatan";
import { SummonMentorPanel } from "@/components/summon/summon-mentor-panel";
import { SummonWorkbench } from "@/components/summon/summon-workbench";
import { SuspectDetail } from "@/components/summon/suspect-panels";
import {
  allCopyStrings,
  ERROR_COPY,
  LOADING_STEP_COPY,
  SUMMON_COPY,
  type ViewErrorKind,
} from "@/lib/summon/copy";
import { DEMO_PRESETS } from "@/lib/summon/demoPresets";
import type { SuspectFile } from "@/lib/summon/types";

const mockRun = vi.mocked(runRuwatan);
const EM_DASH = "\u2014";
const REPO_URL = "https://github.com/owner/repo";

/** Respons fetch minimal: hanya `ok` dan `json()` yang dibaca uiClient. */
function reply(body: unknown, ok = true) {
  return { ok, json: async () => body } as unknown as Response;
}

function stubFetch(impl: () => Promise<Response>) {
  const fn = vi.fn(impl);
  vi.stubGlobal("fetch", fn);
  return fn;
}

function submitUrl() {
  fireEvent.change(screen.getByLabelText(SUMMON_COPY.inputLabel), { target: { value: REPO_URL } });
  fireEvent.click(screen.getByRole("button", { name: SUMMON_COPY.submit }));
}

const liveSuspect: SuspectFile = {
  path: "src/profile.js",
  score: 9,
  tag: "LIVE_SANDBOX",
  curses: ["tuyul"],
  source: "$('#bio').html(window.location.hash);",
};
const staticSuspect: SuspectFile = {
  path: "app/login.php",
  score: 7,
  tag: "STATIC_RITUAL",
  curses: ["sql-concat"],
  source: "<?php $sql = \"SELECT * FROM u WHERE n = '\" . $_POST['n'];",
};

beforeEach(() => mockRun.mockReset());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Summon loading state (9.1)", () => {
  it("shows step copy and advances while the request is pending", () => {
    vi.useFakeTimers();
    stubFetch(() => new Promise<Response>(() => {}));
    render(<SummonWorkbench initialUrl="" />);
    submitUrl();

    expect(screen.getByRole("status").textContent).toBe(LOADING_STEP_COPY["fetching-tree"]);
    expect(screen.getByRole("button", { name: SUMMON_COPY.submitBusy }).hasAttribute("disabled")).toBe(true);

    act(() => void vi.advanceTimersByTime(800));
    expect(screen.getByRole("status").textContent).toBe(LOADING_STEP_COPY.filtering);
    act(() => void vi.advanceTimersByTime(800));
    expect(screen.getByRole("status").textContent).toBe(LOADING_STEP_COPY.scoring);
  });
});

describe("Summon error state (9.2, 9.3, 5.4)", () => {
  it("shows an error with a retry control that repeats the request and keeps the input", async () => {
    const fetchMock = stubFetch(async () => reply({ error: "network", message: "", demoPresetsAvailable: true }, false));
    render(<SummonWorkbench initialUrl="" />);
    submitUrl();

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain(ERROR_COPY.network.title);
    expect((screen.getByLabelText(SUMMON_COPY.inputLabel) as HTMLTextAreaElement).value).toBe(REPO_URL);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fireEvent.click(within(alert).getByRole("button", { name: SUMMON_COPY.retry }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await screen.findByRole("alert");
  });

  it("defines six distinct error messages", () => {
    const kinds = Object.keys(ERROR_COPY) as ViewErrorKind[];
    expect(kinds).toHaveLength(6);
    expect(new Set(kinds.map((k) => ERROR_COPY[k].title)).size).toBe(6);
    expect(new Set(kinds.map((k) => ERROR_COPY[k].body)).size).toBe(6);
  });

  const serverKinds = ["invalid-url", "not-found", "rate-limited", "network", "oversized-input"] as const;
  it.each(serverKinds)("renders the message for server error %s", async (kind) => {
    stubFetch(async () => reply({ error: kind, message: "x", demoPresetsAvailable: true }, false));
    render(<SummonWorkbench initialUrl="" />);
    submitUrl();
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText(ERROR_COPY[kind].title)).toBeTruthy();
    expect(within(alert).getByText(ERROR_COPY[kind].body)).toBeTruthy();
  });

  it("renders the parse-failure message for an unreadable response", async () => {
    stubFetch(async () => reply({ unexpected: true }));
    render(<SummonWorkbench initialUrl="" />);
    submitUrl();
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText(ERROR_COPY["parse-failure"].title)).toBeTruthy();
  });

  it("offers demo presets inside the error panel for rate-limit and network only", async () => {
    for (const kind of ["rate-limited", "network", "not-found"] as const) {
      stubFetch(async () => reply({ error: kind, message: "x", demoPresetsAvailable: true }, false));
      const { unmount } = render(<SummonWorkbench initialUrl="" />);
      submitUrl();
      const alert = await screen.findByRole("alert");
      const inside = within(alert).queryAllByRole("button", { name: /Tuyul Storefront|Banaspati Admin/ });
      expect(inside.length, kind).toBe(kind === "not-found" ? 0 : DEMO_PRESETS.length);
      // Preset selalu tersedia di luar panel error juga (5.4).
      expect(screen.getAllByRole("button", { name: /Tuyul Storefront/ }).length).toBeGreaterThan(0);
      unmount();
    }
  });
});

describe("Offline ritual hint label (8.5)", () => {
  it("labels fallback hints as offline ritual hints and llm hints as AI mentor hints", async () => {
    stubFetch(async () => reply({ hint: "think about the sink", hintLevel: 1, source: "fallback" }));
    render(<SummonMentorPanel path="a.js" source="x" curse="tuyul" />);
    fireEvent.click(screen.getByRole("button", { name: SUMMON_COPY.mentorFirst }));
    expect(await screen.findByText(SUMMON_COPY.offlineHintLabel)).toBeTruthy();
    expect(screen.queryByText(SUMMON_COPY.llmHintLabel)).toBeNull();
    cleanup();

    stubFetch(async () => reply({ hint: "think about the sink", hintLevel: 1, source: "llm" }));
    render(<SummonMentorPanel path="a.js" source="x" curse="tuyul" />);
    fireEvent.click(screen.getByRole("button", { name: SUMMON_COPY.mentorFirst }));
    expect(await screen.findByText(SUMMON_COPY.llmHintLabel)).toBeTruthy();
    expect(screen.queryByText(SUMMON_COPY.offlineHintLabel)).toBeNull();
  });
});

describe("Suspect panels (4.4, 6.7)", () => {
  it("STATIC_RITUAL shows analysis only, with no execute control", () => {
    stubFetch(() => new Promise<Response>(() => {}));
    render(<SuspectDetail suspect={staticSuspect} />);
    expect(screen.getByText(SUMMON_COPY.staticHeading)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /PERFORM|RUN|EXECUTE/i })).toBeNull();
    expect(screen.queryByLabelText(SUMMON_COPY.learnerCodeLabel)).toBeNull();
    expect(screen.queryByText(SUMMON_COPY.liveHeading)).toBeNull();
    expect(mockRun).not.toHaveBeenCalled();
  });

  it("LIVE_SANDBOX hands the suspect to runRuwatan with a fixture and learner code", async () => {
    stubFetch(() => new Promise<Response>(() => {}));
    mockRun.mockResolvedValue({
      gate1: { gate: 1, passed: false, reason: "r", cases: [], evaluated: true, mode: "dynamic" },
      gate2: { gate: 2, passed: false, reason: "n", cases: [], evaluated: false, mode: "dynamic" },
      diff: null,
      receipt: null,
    });
    render(<SuspectDetail suspect={liveSuspect} />);
    expect(screen.getByText(SUMMON_COPY.liveHeading)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /PERFORM RUWATAN/ }));
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    const [fixture, code] = mockRun.mock.calls[0];
    expect(fixture.curse).toBe("tuyul");
    expect(fixture.originalSource).toBe(liveSuspect.source);
    expect(code).toBe(liveSuspect.source);
  });

  it("LIVE_SANDBOX without a recognizable curse is inspect-only", () => {
    stubFetch(() => new Promise<Response>(() => {}));
    render(<SuspectDetail suspect={{ ...liveSuspect, curses: ["unknown"] }} />);
    expect(screen.getByText(SUMMON_COPY.inspectOnlyHeading)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /PERFORM RUWATAN/ })).toBeNull();
  });
});

describe("No em dash in Summon copy and components (9.5)", () => {
  it("allCopyStrings() has no em dash", () => {
    expect(allCopyStrings().filter((s) => s.includes(EM_DASH))).toEqual([]);
  });

  it("src/components/summon/* and the summon page contain no em dash", () => {
    const dir = path.resolve(__dirname, "../../src/components/summon");
    const files = readdirSync(dir).map((f) => path.join(dir, f));
    files.push(path.resolve(__dirname, "../../src/app/(hub)/summon/page.tsx"));
    const offenders = files.filter((f) => readFileSync(f, "utf8").includes(EM_DASH));
    expect(offenders).toEqual([]);
  });
});
