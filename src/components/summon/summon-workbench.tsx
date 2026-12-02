"use client";

import { useEffect, useReducer, useState, type FormEvent } from "react";
import { SuspectDetail } from "@/components/summon/suspect-panels";
import { buttonClass } from "@/components/ui/button";
import { Sprite } from "@/components/ui/sprite";
import { EMPTY_COPY, ERROR_COPY, LOADING_STEP_COPY, SUMMON_COPY } from "@/lib/summon/copy";
import { DEMO_PRESETS } from "@/lib/summon/demoPresets";
import { createSubmissionState, submissionReducer } from "@/lib/summon/submissionReducer";
import { hasRecognizableCurse } from "@/lib/summon/toMissionFixture";
import type { SuspectFile } from "@/lib/summon/types";
import { postSummon } from "@/lib/summon/uiClient";

const STEP_INTERVAL_MS = 800;

function spriteFor(suspect: SuspectFile): string {
  if (suspect.tag === "STATIC_RITUAL") return "/sprites/pedupaan-kemenyan.jpg";
  const first = suspect.curses.find((c) => ["tuyul", "santet", "banaspati", "genderuwo"].includes(c));
  return first ? `/sprites/${first}.jpg` : "/sprites/primbon-book.jpg";
}

/** Demo_Preset selalu dapat dipilih (Requirement 5.4), juga saat Loading atau Error. */
function PresetButtons({ onSelect }: { onSelect: (id: string) => void }) {
  return (
    <div className="border border-bronze-bright bg-obsidian p-3">
      <h2 className="font-mono text-[11px] font-bold text-brass">{SUMMON_COPY.presetsHeading}</h2>
      <p className="mt-1 text-[11px] text-sandstone">{SUMMON_COPY.presetsHint}</p>
      <div className="mt-2 flex flex-wrap gap-3">
        {DEMO_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => onSelect(preset.id)}
            className={buttonClass("ghost", "sm")}
          >
            [ {preset.label} ]
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
 * Layar Summon Mode: form input, state Loading/Empty/Error, daftar Top 3, dan panel detail.
 * Alur: validasi instan (`parseInput` via submissionReducer) -> POST /api/summon -> reducer.
 * Input tidak pernah dikosongkan oleh Empty/Error (Requirement 9.4).
 *
 * 🔴 [CRITICAL - SECURITY & SANDBOX]
 * Isi file GitHub hanya dirender sebagai teks. Eksekusi hanya lewat RuwatanPanel (iframe
 * sandbox sisi klien); suspect STATIC_RITUAL tidak punya kontrol eksekusi.
 */
export function SummonWorkbench({ initialUrl }: { initialUrl: string }) {
  const [state, dispatch] = useReducer(submissionReducer, initialUrl, createSubmissionState);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const { phase, seq } = state;
  const loading = phase.name === "loading";
  const loadingRequest = phase.name === "loading" ? phase.request : null;

  // Panggilan jaringan per permintaan; cleanup membatalkan permintaan yang digantikan.
  useEffect(() => {
    if (!loadingRequest) return;
    const controller = new AbortController();
    postSummon(loadingRequest, controller.signal).then(
      (outcome) => dispatch({ type: "resolved", seq, outcome }),
      () => {
        /* dibatalkan: permintaan baru sudah mengambil alih */
      },
    );
    return () => controller.abort();
    // `loadingRequest` dipilih berdasarkan seq; hanya seq baru yang memulai permintaan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seq]);

  // Indikator langkah: server tidak melaporkan progres, jadi langkah maju berdasarkan waktu.
  useEffect(() => {
    if (!loading) return;
    const id = setInterval(() => dispatch({ type: "advance" }), STEP_INTERVAL_MS);
    return () => clearInterval(id);
  }, [loading, seq]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSelectedPath(null);
    dispatch({ type: "submit" });
  }

  function onPreset(presetId: string) {
    setSelectedPath(null);
    dispatch({ type: "selectPreset", presetId });
  }

  const suspects = phase.name === "results" ? phase.response.suspects : [];
  const selected = suspects.find((s) => s.path === selectedPath) ?? suspects[0];
  const showPresetsInError =
    phase.name === "error" && (phase.kind === "rate-limited" || phase.kind === "network");

  return (
    <div className="flex flex-col gap-5 border-2 border-brass bg-ebony p-6">
      <div>
        <p className="font-mono text-[11px] font-bold tracking-[0.12em] text-brass">{SUMMON_COPY.kicker}</p>
        <h1 className="mt-2 font-mono text-xl font-bold">{SUMMON_COPY.heading}</h1>
      </div>

      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
        <label htmlFor="summon-input" className="font-mono text-[11px] font-bold text-brass">
          {SUMMON_COPY.inputLabel}
        </label>
        <textarea
          id="summon-input"
          value={state.input}
          onChange={(e) => dispatch({ type: "edit", input: e.target.value })}
          spellCheck={false}
          autoComplete="off"
          rows={4}
          placeholder={SUMMON_COPY.inputPlaceholder}
          aria-invalid={phase.name === "error" || phase.name === "empty" ? true : undefined}
          className="w-full resize-y border-2 border-brass bg-obsidian p-3 font-mono text-[13px]"
        />
        <div>
          <button type="submit" disabled={loading} aria-busy={loading} className={buttonClass("brass")}>
            {loading ? SUMMON_COPY.submitBusy : SUMMON_COPY.submit}
          </button>
        </div>
      </form>

      {!showPresetsInError ? <PresetButtons onSelect={onPreset} /> : null}

      <section aria-label="Summon results" aria-live="polite" className="flex flex-col gap-4">
        {phase.name === "idle" ? (
          <p className="border border-bronze-bright p-4 font-mono text-xs text-sandstone">{SUMMON_COPY.idle}</p>
        ) : null}

        {phase.name === "loading" ? (
          <p role="status" className="border border-brass bg-brass-wash p-4 font-mono text-xs text-brass-light">
            {LOADING_STEP_COPY[phase.step]}
          </p>
        ) : null}

        {phase.name === "empty" ? (
          <div className="border border-jade bg-jade-wash p-4">
            <p className="font-mono text-xs font-bold text-jade-light">{EMPTY_COPY[phase.reason].title}</p>
            <p className="mt-1 text-xs leading-5 text-sandstone">{EMPTY_COPY[phase.reason].body}</p>
          </div>
        ) : null}

        {phase.name === "error" ? (
          <div role="alert" className="flex flex-col gap-3 border border-crimson bg-crimson-wash p-4">
            <p className="font-mono text-xs font-bold text-crimson-light">{ERROR_COPY[phase.kind].title}</p>
            <p className="text-xs leading-5 text-parchment">{ERROR_COPY[phase.kind].body}</p>
            {phase.resetAt ? (
              <p className="font-mono text-[11px] text-sandstone">
                {SUMMON_COPY.resetAtPrefix}
                {phase.resetAt}
              </p>
            ) : null}
            <div>
              <button type="button" onClick={() => dispatch({ type: "retry" })} className={buttonClass("crimson", "sm")}>
                {SUMMON_COPY.retry}
              </button>
            </div>
            {showPresetsInError ? <PresetButtons onSelect={onPreset} /> : null}
          </div>
        ) : null}

        {phase.name === "results" ? (
          <>
            {phase.response.usedDemoPreset ? (
              <p className="border border-bronze-bright p-3 font-mono text-[11px] text-sandstone">
                {SUMMON_COPY.demoNotice}
              </p>
            ) : null}
            {phase.response.truncated ? (
              <p className="border border-brass bg-brass-wash p-3 font-mono text-[11px] text-brass-light">
                {SUMMON_COPY.truncatedNotice}
              </p>
            ) : null}

            <h2 className="font-mono text-[11px] font-bold tracking-wide text-brass">{SUMMON_COPY.suspectsHeading}</h2>
            <ol className="flex flex-col gap-3">
              {suspects.map((suspect, index) => {
                const active = selected?.path === suspect.path;
                const live = suspect.tag === "LIVE_SANDBOX";
                return (
                  <li
                    key={suspect.path}
                    className={`flex items-center gap-4 border-2 bg-ebony-deep p-3 ${
                      active ? "border-brass" : "border-crimson"
                    }`}
                  >
                    <Sprite src={spriteFor(suspect)} alt="" size={48} className="h-12 w-12 shrink-0" />
                    <div className="min-w-0 flex-1">
                      {/* Teks saja: path dan isi repo tidak tepercaya. */}
                      <p className="truncate font-mono text-sm font-bold">
                        {index + 1}. {suspect.path}
                      </p>
                      <p className="font-mono text-[11px] text-sandstone">
                        {live ? SUMMON_COPY.liveTag : SUMMON_COPY.staticTag} | {SUMMON_COPY.scoreLabel} {suspect.score}
                        {" | "}
                        {suspect.curses.join(", ")}
                        {live && !hasRecognizableCurse(suspect) ? ` | ${SUMMON_COPY.inspectOnlyHeading}` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedPath(suspect.path)}
                      aria-pressed={active}
                      className={buttonClass(active ? "jade" : "outline", "sm")}
                    >
                      {active ? SUMMON_COPY.selectedSuspect : SUMMON_COPY.selectSuspect}
                    </button>
                  </li>
                );
              })}
            </ol>

            {selected ? <SuspectDetail key={`${seq}:${selected.path}`} suspect={selected} /> : null}
          </>
        ) : null}
      </section>
    </div>
  );
}
