"use client";

import { useMemo, useState } from "react";
import { RuwatanPanel } from "@/components/ruwatan/ruwatan-panel";
import { SummonMentorPanel } from "@/components/summon/summon-mentor-panel";
import { buttonClass } from "@/components/ui/button";
import { SUMMON_COPY } from "@/lib/summon/copy";
import { hasRecognizableCurse, toMissionFixture } from "@/lib/summon/toMissionFixture";
import type { SuspectFile } from "@/lib/summon/types";
import { mentorCurseFor } from "@/lib/summon/uiClient";

/** 🔴 Sumber tidak tepercaya: selalu `<pre>` teks React, tidak pernah HTML. */
function SourceText({ source }: { source: string }) {
  return (
    <div className="mt-3">
      <h4 className="font-mono text-[10px] font-bold text-brass">{SUMMON_COPY.sourceHeading}</h4>
      <pre className="mt-1 max-h-72 overflow-auto whitespace-pre border border-bronze-bright bg-obsidian p-3 font-mono text-xs leading-5">
        {source}
      </pre>
    </div>
  );
}

function LiveRuwatan({ suspect }: { suspect: SuspectFile }) {
  const [code, setCode] = useState(suspect.source);
  // Fixture dibangun sekali per suspect: runRuwatan() menerima fixture stabil.
  const fixture = useMemo(() => toMissionFixture(suspect), [suspect]);
  const changed = code !== suspect.source;

  return (
    <div className="border border-jade bg-ebony-deep">
      <div className="p-3">
        <h3 className="font-mono text-[11px] font-bold text-jade-light">{SUMMON_COPY.liveHeading}</h3>
        <p className="mt-1 text-xs leading-5 text-sandstone">{SUMMON_COPY.liveBody}</p>
        <label htmlFor="learner-code" className="mt-3 block font-mono text-[10px] font-bold text-brass">
          {SUMMON_COPY.learnerCodeLabel}
        </label>
        <textarea
          id="learner-code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          spellCheck={false}
          rows={12}
          className="mt-1 w-full resize-y border border-bronze-bright bg-obsidian p-3 font-mono text-xs leading-5"
        />
        <button
          type="button"
          onClick={() => setCode(suspect.source)}
          disabled={!changed}
          className={`${buttonClass("crimson", "sm")} mt-2`}
        >
          {SUMMON_COPY.resetCode}
        </button>
      </div>
      <RuwatanPanel fixture={fixture} learnerCode={code} />
    </div>
  );
}

/**
 * 🔴 [CRITICAL - SECURITY & SANDBOX]
 * Memilih panel per Sandbox_Tag. Hanya `LIVE_SANDBOX` dengan curse yang dikenali yang diserahkan
 * ke runRuwatan() (iframe sandbox 1500ms, sisi klien). `STATIC_RITUAL` TIDAK PERNAH mendapat
 * kontrol eksekusi (Requirement 4.4): hanya hasil analisis pola dan audit mentor.
 */
export function SuspectDetail({ suspect }: { suspect: SuspectFile }) {
  const curse = mentorCurseFor(suspect);

  let body;
  if (suspect.tag === "LIVE_SANDBOX") {
    body = hasRecognizableCurse(suspect) ? (
      <LiveRuwatan suspect={suspect} />
    ) : (
      <div className="border border-bronze-bright bg-ebony-deep p-3">
        <h3 className="font-mono text-[11px] font-bold text-brass">{SUMMON_COPY.inspectOnlyHeading}</h3>
        <p className="mt-1 text-xs leading-5 text-sandstone">{SUMMON_COPY.inspectOnlyBody}</p>
        <SourceText source={suspect.source} />
      </div>
    );
  } else {
    body = (
      <div className="border border-bronze-bright bg-ebony-deep p-3">
        <h3 className="font-mono text-[11px] font-bold text-parchment">{SUMMON_COPY.staticHeading}</h3>
        <p className="mt-1 text-xs leading-5 text-sandstone">{SUMMON_COPY.staticBody}</p>
        <h4 className="mt-3 font-mono text-[10px] font-bold text-brass">{SUMMON_COPY.staticPatterns}</h4>
        <ul className="mt-1 flex flex-wrap gap-2">
          {suspect.curses.map((c) => (
            <li key={c} className="border border-crimson bg-crimson-wash px-2 py-1 font-mono text-[11px] text-crimson-light">
              {c}
            </li>
          ))}
        </ul>
        <SourceText source={suspect.source} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {body}
      <SummonMentorPanel path={suspect.path} source={suspect.source} curse={curse} />
    </div>
  );
}
