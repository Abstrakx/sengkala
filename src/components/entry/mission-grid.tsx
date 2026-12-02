"use client";

import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { Sprite } from "@/components/ui/sprite";
import { useCleansed } from "@/lib/progress";
import { MISSIONS } from "@/missions";
import type { Difficulty } from "@/missions/types";

type CardState = "cleansed" | "active" | "open";

const STATE_STYLE: Record<CardState, { border: string; meta: string }> = {
  cleansed: { border: "border-jade", meta: "text-jade-light" },
  active: { border: "border-crimson", meta: "text-crimson-light" },
  open: { border: "border-brass", meta: "text-brass" },
};

const DIFFICULTY: Record<Difficulty, string> = {
  novice: "NOVICE",
  adept: "ADEPT",
  master: "MASTER",
};

/**
 * The four curated curses. A card is jade once cleansed, crimson for the next
 * unfinished curse, and brass for the rest. State comes from the local ledger.
 */
export function MissionGrid() {
  const cleansed = useCleansed();
  const firstOpen = MISSIONS.find((m) => !cleansed.includes(m.id))?.id;

  return (
    <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
      {MISSIONS.map((mission) => {
        const state: CardState = cleansed.includes(mission.id)
          ? "cleansed"
          : mission.id === firstOpen
            ? "active"
            : "open";
        const style = STATE_STYLE[state];
        const done = state === "cleansed";

        return (
          <li key={mission.id} className={`flex flex-col border-2 bg-ebony p-5 ${style.border}`}>
            <div className="flex h-[214px] items-center justify-center overflow-hidden bg-obsidian">
              <Sprite
                src={mission.sprite}
                alt={`${mission.epithet} sprite`}
                size={214}
                motion={done ? "none" : "idle"}
                className="h-full w-full"
              />
            </div>
            <p className={`mt-4 font-mono text-[11px] font-bold ${style.meta}`}>
              BAB {String(mission.chapter).padStart(2, "0")} | {DIFFICULTY[mission.difficulty]} | {mission.cwe}
            </p>
            <h3 className="mt-2 font-mono text-[19px] font-bold">{mission.title}</h3>
            <p className="mt-2 flex-1 text-[13px] leading-[19px] text-sandstone">{mission.summary}</p>
            <Link
              href={done ? `/mission/${mission.id}/postmortem` : `/mission/${mission.id}`}
              className={`${buttonClass(done ? "jade" : state === "active" ? "crimson" : "outline")} mt-5 h-11 w-full`}
            >
              {done ? "[ VIEW POSTMORTEM ]" : "[ BEGIN RUWATAN ]"}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
