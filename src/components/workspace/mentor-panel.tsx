"use client";

import { useState } from "react";
import { buttonClass } from "@/components/ui/button";
import type { MissionDefinition } from "@/missions/types";

// 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
// Tangga petunjuk Socratic 3 langkah. Petunjuk 1 hanya menjelaskan aliran taint,
// petunjuk 2 mengajukan pertanyaan, petunjuk 3 baru menyebut pola aman tanpa menulis solusinya.

const STEP_LABEL = ["HOW IT FLOWS", "GUIDING QUESTION", "SAFE PATTERN"] as const;

/** Socratic mentor with a progressive 3-step hint ladder. */
export function MentorPanel({ mission }: { mission: MissionDefinition }) {
  const [unlocked, setUnlocked] = useState(1);
  const shown = mission.hints.slice(0, unlocked);

  return (
    <section aria-label="AI Mentor" className="flex min-h-0 flex-col border-b border-bronze p-4">
      <h2 className="font-mono text-[11px] font-bold tracking-[0.1em] text-brass">
        AI MENTOR (SOCRATIC) | HINT {unlocked} / 3
      </h2>

      <ol className="mt-3 flex flex-col gap-3" aria-live="polite">
        {shown.map((hint, index) => (
          <li
            key={index}
            className={`border p-3 text-[13px] leading-5 ${
              index === 1 ? "border-brass bg-brass-wash text-brass-light" : "border-bronze-bright bg-ebony text-parchment"
            }`}
          >
            <span className="mb-1 block font-mono text-[10px] font-bold text-sandstone">
              HINT {index + 1} | {STEP_LABEL[index]}
            </span>
            {hint}
          </li>
        ))}
      </ol>

      {unlocked < 3 ? (
        <button
          type="button"
          onClick={() => setUnlocked((n) => Math.min(3, n + 1))}
          className={`${buttonClass("outline", "sm")} mt-3 w-full`}
        >
          [ UNLOCK HINT {unlocked + 1} / 3 ]
        </button>
      ) : (
        <p className="mt-3 font-mono text-[11px] text-sandstone">
          All hints unlocked. The patch is yours to write.
        </p>
      )}
    </section>
  );
}
