"use client";

import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { Sprite } from "@/components/ui/sprite";
import { useCleansed } from "@/lib/progress";
import { MISSIONS } from "@/missions";

/** Rows for each curse, with an empty state when nothing is cleansed yet. */
export function LedgerList() {
  const cleansed = useCleansed();

  return (
    <>
      {cleansed.length === 0 ? (
        <p className="mt-6 border border-bronze-bright bg-ebony p-4 font-mono text-xs text-sandstone">
          No curse has been cleansed yet. Open Kitab Primbon and begin your first Ruwatan.
        </p>
      ) : null}

      <ul className="mt-6 flex flex-col gap-3">
        {MISSIONS.map((mission) => {
          const done = cleansed.includes(mission.id);
          return (
            <li
              key={mission.id}
              className={`flex items-center gap-4 border-2 bg-ebony p-3 ${done ? "border-jade" : "border-bronze-bright"}`}
            >
              <Sprite src={mission.sprite} alt="" size={56} className="h-14 w-14 shrink-0" />
              <div className="flex-1">
                <p className="font-mono text-sm font-bold">{mission.title}</p>
                <p className={`font-mono text-[11px] ${done ? "text-jade-light" : "text-sandstone"}`}>
                  {done ? "CLEANSED" : "STILL CURSED"} | {mission.cwe}
                </p>
              </div>
              <Link
                href={done ? `/mission/${mission.id}/postmortem` : `/mission/${mission.id}`}
                className={buttonClass(done ? "jade" : "outline", "sm")}
              >
                {done ? "[ VIEW POSTMORTEM ]" : "[ MULAI RUWATAN ]"}
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
