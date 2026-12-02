"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { markCleansed } from "@/lib/progress";
import { runRuwatan, SandboxCreationError } from "@/lib/ruwatan";
import type { DiffLine, GateResult, MissionFixture, RunRuwatanResult } from "@/lib/ruwatan";

type RunState =
  | { status: "idle" }
  | { status: "running" }
  | { status: "done"; result: RunRuwatanResult }
  | { status: "error"; kind: "sandbox" | "unknown" };

const DIFF_ROW: Record<DiffLine["marker"], string> = {
  unchanged: "text-sandstone-dim",
  removed: "bg-crimson-wash text-crimson-light border-l-2 border-crimson",
  added: "bg-jade-wash text-jade-light border-l-2 border-jade",
};
const DIFF_MARK: Record<DiffLine["marker"], string> = { unchanged: " ", removed: "-", added: "+" };

/** Teks ringkas status satu gate untuk kotak Gate. */
function gateSummary(state: RunState, gate: GateResult | undefined, label: string): string {
  if (state.status === "running") return "[RUNNING] Casting the ritual...";
  if (!gate) return `[PENDING] ${label}`;
  if (!gate.evaluated) return "[NOT EVALUATED] Gate 1 failed first";
  return gate.passed ? "[CLEANSED] Passed" : "[CURSED] Failed";
}

function gateTone(state: RunState, gate: GateResult | undefined): string {
  if (state.status !== "done" || !gate || !gate.evaluated) return "text-sandstone-dim";
  return gate.passed ? "text-jade-light" : "text-crimson";
}

/**
 * 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
 * Panel `[ PERFORM RUWATAN ]`: memanggil runRuwatan() (satu-satunya entry point) lalu
 * menampilkan state loading, kegagalan gate (#C83E2B), Diff_View + receipt (#3B8C6E),
 * error pembuatan frame dengan retry, dan label `static` untuk Static Ritual.
 *
 * 🔴 [CRITICAL - SECURITY & SANDBOX]
 * Kode learner, diff, dan reason hanya dirender sebagai teks React (tanpa
 * dangerouslySetInnerHTML). Eksekusi terjadi di iframe sandbox sisi klien saja.
 */
export function RuwatanPanel({
  fixture,
  learnerCode,
}: {
  fixture: MissionFixture;
  learnerCode: string;
}) {
  const [state, setState] = useState<RunState>({ status: "idle" });
  // Guard: hasil run lama diabaikan bila komponen unmount atau run baru dimulai.
  const runId = useRef(0);
  const running = state.status === "running";

  useEffect(() => {
    const ref = runId;
    return () => {
      ref.current += 1;
    };
  }, []);

  const perform = useCallback(async () => {
    const id = ++runId.current;
    setState({ status: "running" });
    try {
      const result = await runRuwatan(fixture, learnerCode);
      // Diff and receipt exist only when both gates passed. A pass is a pass even if the learner
      // started another run meanwhile, so the ledger is updated before the stale-run check.
      if (result.diff && result.receipt) markCleansed(fixture.curse);
      if (id === runId.current) setState({ status: "done", result });
    } catch (err) {
      if (id !== runId.current) return;
      // 🔴 Pesan error mentah tidak ditampilkan agar tidak membocorkan detail internal.
      setState({ status: "error", kind: err instanceof SandboxCreationError ? "sandbox" : "unknown" });
    }
  }, [fixture, learnerCode]);

  const result = state.status === "done" ? state.result : undefined;
  const gate1 = result?.gate1;
  const gate2 = result?.gate2;
  const passed = !!result && result.diff !== null && result.receipt !== null;
  const failedGates = [gate1, gate2].filter((g): g is GateResult => !!g && g.evaluated && !g.passed);

  return (
    <div className="shrink-0 border-t border-bronze bg-ebony-deep">
      {state.status === "error" ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 border-b border-crimson bg-crimson-wash p-3">
          <p className="font-mono text-[11px] text-crimson">
            {state.kind === "sandbox"
              ? "The sandbox frame could not be created. No code was run."
              : "The ritual failed unexpectedly. No code was run."}
          </p>
          <button type="button" onClick={perform} className={`${buttonClass("crimson", "sm")} ml-auto`}>
            [ RETRY ]
          </button>
        </div>
      ) : null}

      {running ? (
        <p role="status" className="border-b border-bronze p-3 font-mono text-[11px] text-brass">
          Verifying in the sandbox (1500ms guard per case)...
        </p>
      ) : null}

      {failedGates.length > 0 ? (
        <ul aria-label="Failed gates" className="space-y-1 border-b border-bronze p-3 font-mono text-[11px]">
          {failedGates.map((g) => (
            <li key={g.gate} className="text-crimson">
              GATE {g.gate} FAILED: {g.reason}
              {g.mode === "static" ? " (static)" : ""}
              {g.astWarning ? ` (line ${g.astWarning.line}, col ${g.astWarning.column}: ${g.astWarning.message})` : ""}
              {g.cases
                .filter((c) => !c.passed)
                .map((c) => ` | ${c.caseId}${c.errorMessage ? `: ${c.errorMessage}` : ""}`)
                .join("")}
            </li>
          ))}
        </ul>
      ) : null}

      {result && result.diff && result.receipt ? (
        <section aria-label="Ruwatan complete" className="max-h-72 overflow-auto border-b border-jade bg-jade-wash/40">
          <h2 className="p-3 font-mono text-[11px] font-bold text-jade-light">
            RUWATAN COMPLETE: THE CURSE IS CLEANSED
          </h2>
          <pre className="overflow-x-auto py-1 font-mono text-xs leading-6">
            {result.diff.map((d, i) => (
              <div key={i} className={`flex gap-3 px-3 ${DIFF_ROW[d.marker]}`}>
                <span className="w-3 shrink-0 select-none">{DIFF_MARK[d.marker]}</span>
                <span className="whitespace-pre">{d.line}</span>
              </div>
            ))}
          </pre>
          <h3 className="px-3 pt-2 font-mono text-[10px] font-bold text-jade-light">VERIFICATION RECEIPT</h3>
          <pre className="overflow-x-auto p-3 font-mono text-[11px] leading-5 text-jade-light">
            {JSON.stringify(result.receipt, null, 2)}
          </pre>
        </section>
      ) : null}

      <div className="flex flex-wrap items-center gap-3 p-3">
        <div className="flex min-w-[150px] flex-col border border-bronze-bright p-2 font-mono text-[10px]">
          <span className="font-bold text-sandstone">
            GATE 1: FUNCTIONAL CHECK{gate1?.mode === "static" ? " (static)" : ""}
          </span>
          <span className={gateTone(state, gate1)}>{gateSummary(state, gate1, "Normal input untested")}</span>
        </div>
        <div className="flex min-w-[150px] flex-col border border-bronze-bright p-2 font-mono text-[10px]">
          <span className="font-bold text-sandstone">
            GATE 2: EXPLOIT PAYLOAD{gate2?.mode === "static" ? " (static)" : ""}
          </span>
          <span className={gateTone(state, gate2)}>{gateSummary(state, gate2, "Payloads not fired")}</span>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          {passed ? (
            <Link href={`/mission/${fixture.curse}/postmortem`} className={buttonClass("jade")}>
              [ VIEW POSTMORTEM ]
            </Link>
          ) : null}
          <button
            type="button"
            onClick={perform}
            disabled={running}
            aria-busy={running}
            className={buttonClass("brass")}
          >
            {running ? "[ PERFORMING... ]" : "[ PERFORM RUWATAN ]"}
          </button>
        </div>
      </div>
    </div>
  );
}
