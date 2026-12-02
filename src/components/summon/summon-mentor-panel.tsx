"use client";

import { useEffect, useReducer, useRef, useState } from "react";
import { buttonClass } from "@/components/ui/button";
import {
  createHintLadderState,
  getNextHintLevel,
  getShownLevel,
  hintLadderReducer,
  isFirstHintEnabled,
  resolveRequestLevel,
} from "@/lib/mentor/hintLadder";
import type { CurseKind, HintLevel, HintSource } from "@/lib/mentor/types";
import { HINT_STEP_LABEL, SUMMON_COPY } from "@/lib/summon/copy";
import { MENTOR_MAX_CODE_CHARS, postMentor } from "@/lib/summon/uiClient";

interface ShownHint {
  level: HintLevel;
  text: string;
  source: HintSource;
}

/**
 * 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
 * Panel mentor Socratic untuk satu Suspect_File. Urutan hint dipaksa oleh `hintLadderReducer`
 * (level N hanya diminta setelah N-1 tampil, Requirement 7.6 dan 7.7). Hint dengan
 * `source === "fallback"` diberi label "offline ritual hint" (Requirement 8.5).
 *
 * 🔴 [CRITICAL - SECURITY & SANDBOX]
 * Teks hint dari LLM tidak tepercaya: dirender sebagai teks React, tidak pernah sebagai HTML.
 * Komponen ini harus diberi `key` unik per suspect agar state ladder tidak bocor antar file.
 */
export function SummonMentorPanel({
  path,
  source,
  curse,
}: {
  path: string;
  source: string;
  curse: CurseKind | null;
}) {
  const [ladder, dispatch] = useReducer(hintLadderReducer, undefined, createHintLadderState);
  const [hints, setHints] = useState<ShownHint[]>([]);
  const [failedLevel, setFailedLevel] = useState<HintLevel | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const ref = abortRef;
    return () => ref.current?.abort();
  }, []);

  const pending = Object.hasOwn(ladder.pending, path);
  const firstEnabled = isFirstHintEnabled(ladder, path);
  const nextLevel = getNextHintLevel(ladder, path);
  const shown = getShownLevel(ladder, path);

  async function ask(requested: HintLevel) {
    if (curse === null) return;
    // Level efektif: N tanpa N-1 yang tampil diturunkan ke level terendah yang belum tampil.
    const level = resolveRequestLevel(ladder, path, requested);
    dispatch({ type: "request", path, level: requested });
    setFailedLevel(null);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const outcome = await postMentor({ code: source, curse, hintLevel: level }, controller.signal);
      if (controller.signal.aborted) return;
      if (outcome.ok) {
        setHints((prev) => [...prev, { level, text: outcome.hint.hint, source: outcome.hint.source }]);
        dispatch({ type: "displayed", path, level });
      } else {
        dispatch({ type: "failed", path });
        setFailedLevel(level);
      }
    } catch {
      // Aborted karena unmount: tidak ada state yang perlu diperbarui.
    }
  }

  return (
    <section aria-label="AI Mentor" className="border border-bronze-bright bg-ebony p-4">
      <h3 className="font-mono text-[11px] font-bold tracking-[0.1em] text-brass">
        {SUMMON_COPY.mentorHeading} | HINT {shown} / 3
      </h3>

      {curse === null ? (
        <p className="mt-3 font-mono text-[11px] text-sandstone">{SUMMON_COPY.mentorNoCurse}</p>
      ) : null}

      {curse !== null && hints.length === 0 && !pending && failedLevel === null ? (
        <p className="mt-3 font-mono text-[11px] text-sandstone">{SUMMON_COPY.mentorIdle}</p>
      ) : null}

      <ol className="mt-3 flex flex-col gap-3" aria-live="polite">
        {hints.map((hint) => (
          <li key={hint.level} className="border border-bronze-bright bg-ebony-deep p-3 text-[13px] leading-5">
            <span className="mb-1 flex flex-wrap items-center gap-2 font-mono text-[10px] font-bold text-sandstone">
              HINT {hint.level} | {HINT_STEP_LABEL[hint.level - 1]}
              <span
                className={`border px-2 py-0.5 ${
                  hint.source === "fallback"
                    ? "border-brass text-brass-light"
                    : "border-jade text-jade-light"
                }`}
              >
                {hint.source === "fallback" ? SUMMON_COPY.offlineHintLabel : SUMMON_COPY.llmHintLabel}
              </span>
            </span>
            {/* Teks saja: output mentor tidak pernah dirender sebagai HTML. */}
            <p className="whitespace-pre-wrap">{hint.text}</p>
          </li>
        ))}
      </ol>

      {pending ? (
        <p role="status" className="mt-3 border border-brass bg-brass-wash p-3 font-mono text-[11px] text-brass-light">
          {SUMMON_COPY.mentorLoading}
        </p>
      ) : null}

      {failedLevel !== null ? (
        <div role="alert" className="mt-3 flex flex-wrap items-center gap-3 border border-crimson bg-crimson-wash p-3">
          <p className="font-mono text-[11px] text-crimson-light">{SUMMON_COPY.mentorError}</p>
          <button
            type="button"
            onClick={() => void ask(failedLevel)}
            className={`${buttonClass("crimson", "sm")} ml-auto`}
          >
            {SUMMON_COPY.mentorRetry}
          </button>
        </div>
      ) : null}

      {curse !== null && firstEnabled && failedLevel === null ? (
        <button type="button" onClick={() => void ask(1)} className={`${buttonClass("outline", "sm")} mt-3 w-full`}>
          {SUMMON_COPY.mentorFirst}
        </button>
      ) : null}

      {curse !== null && nextLevel !== null ? (
        <button
          type="button"
          onClick={() => void ask(nextLevel)}
          className={`${buttonClass("outline", "sm")} mt-3 w-full`}
        >
          {SUMMON_COPY.mentorNext} ({nextLevel} / 3)
        </button>
      ) : null}

      {shown === 3 ? <p className="mt-3 font-mono text-[11px] text-sandstone">{SUMMON_COPY.mentorDone}</p> : null}

      {source.length > MENTOR_MAX_CODE_CHARS ? (
        <p className="mt-3 font-mono text-[10px] text-sandstone-dim">{SUMMON_COPY.mentorTruncated}</p>
      ) : null}
    </section>
  );
}
