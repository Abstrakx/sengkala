"use client";

import Link from "next/link";
import { useMemo } from "react";
import { RajahGraph } from "@/components/rajah/rajah-graph";
import { buttonClass } from "@/components/ui/button";
import { DiffView } from "@/components/ui/diff-view";
import { Sprite } from "@/components/ui/sprite";
import { diffLines, trimContext } from "@/lib/diff";
import { useCleansed } from "@/lib/progress";
import { MISSIONS, nextMission } from "@/missions";
import { previewGraph } from "@/missions/preview-graph";
import type { MissionDefinition } from "@/missions/types";

/** Screen 04: Ruwatan complete, shown only for spirits recorded as cleansed. */
export function Postmortem({ mission }: { mission: MissionDefinition }) {
  const cleansed = useCleansed();
  const done = cleansed.includes(mission.id);
  const graph = useMemo(() => previewGraph(mission.id, "cleansed"), [mission.id]);
  const diff = useMemo(
    () => trimContext(diffLines(mission.vulnerableCode, mission.referencePatch), 1),
    [mission],
  );
  const next = nextMission(mission.id);

  if (!done) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-4 p-8 text-center">
        <Sprite src={mission.sprite} alt={`${mission.epithet} sprite`} size={160} />
        <h1 className="font-mono text-xl font-bold text-crimson-light">{mission.id.toUpperCase()} STILL ROAMS</h1>
        <p className="text-sm text-sandstone">
          The postmortem opens after both Ruwatan gates pass for this curse.
        </p>
        <Link href={`/mission/${mission.id}`} className={buttonClass("crimson")}>
          [ BEGIN RUWATAN ]
        </Link>
      </main>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#0b1411]">
      <header className="flex h-12 items-center gap-4 border-b border-jade bg-ebony-deep px-6">
        <Sprite src="/sprites/ruwatan-seal.jpg" alt="Ruwatan seal" size={32} />
        <p className="font-mono text-xs font-bold">
          SENGKALA / BAB {String(mission.chapter).padStart(2, "0")}: {mission.id.toUpperCase()} / POSTMORTEM RUWATAN
        </p>
        <span className="ml-auto flex h-8 items-center gap-2 border-[1.5px] border-jade bg-jade-wash px-3 font-mono text-[11px] font-bold text-jade-light">
          <Sprite src="/sprites/pedupaan-kemenyan.jpg" alt="" size={20} />
          DIRUWAT: {cleansed.length} / {MISSIONS.length} SENGKALA
        </span>
      </header>
      <div className="batik-trim" aria-hidden="true" />

      <div className="grid flex-1 grid-cols-1 gap-6 p-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <section className="flex flex-col items-center border-2 border-jade bg-jade-wash/40 p-6">
          <Sprite src="/gif/ruwatan-success.gif" alt="Ruwatan seal cleansed" size={160} />
          <p lang="jv-Java" className="mt-3 font-javanese text-base tracking-[0.08em] text-jade-light">
            ꦫꦲꦪꦸ
          </p>
          <p className="mt-1 font-mono text-[11px] font-bold tracking-[0.12em] text-jade-light">
            RUWATAN COMPLETE | BOTH GATES PASSED
          </p>
          <h1 className="mt-1 font-mono text-2xl font-bold">{mission.id.toUpperCase()} BANISHED</h1>
          <div className="mt-5 flex min-h-[460px] w-full flex-1 flex-col border border-jade bg-ebony-deep">
            <h2 className="border-b border-jade p-3 font-mono text-[11px] font-bold text-jade-light">
              RAJAH TAINT MAP | CLEANSED (0 CURSED PATHS)
            </h2>
            <div className="min-h-0 flex-1">
              <RajahGraph graph={graph} onJumpToLine={() => undefined} />
            </div>
          </div>
        </section>

        <section className="flex flex-col gap-4 border-2 border-jade bg-ebony p-6">
          <div className="flex items-start gap-4">
            <div className="flex-1">
              <p className="font-mono text-[11px] font-bold text-brass">
                SECURITY POSTMORTEM | {mission.cwe}
              </p>
              <h2 className="mt-2 font-mono text-xl font-bold">{mission.postmortem.title}</h2>
              <p className="mt-3 text-sm leading-6 text-sandstone">{mission.postmortem.body}</p>
            </div>
            <Sprite src="/sprites/gunungan-wayang.jpg" alt="Gunungan crest" size={72} className="hidden h-[72px] w-[72px] sm:block" />
          </div>

          <div className="border border-bronze-bright bg-obsidian">
            <h3 className="border-b border-bronze p-3 font-mono text-[11px] font-bold text-brass">
              PATCH DIFF: {mission.fileName}
            </h3>
            <DiffView lines={diff} empty="No diff available." />
          </div>

          <div className="border border-jade bg-jade-wash/50 p-3">
            <h3 className="font-mono text-[11px] font-bold text-jade-light">
              RUWATAN VERIFICATION RECEIPT (CLIENT-SIDE HARNESS)
            </h3>
            <pre className="mt-2 whitespace-pre-wrap font-mono text-[11px] leading-5 text-parchment">
              {[
                ...mission.functionalCases.map((c) => `[PASS] Gate 1 Functional Check : ${c.label}`),
                ...mission.exploitPayloads.map((_, i) => `[PASS] Gate 2 Exploit Payload ${i + 1} : blocked`),
                `[PASS] AST Sink Assertion   : dangerous sink neutralized`,
              ].join("\n")}
            </pre>
          </div>

          <div className="mt-auto flex flex-wrap gap-3">
            {next ? (
              <Link href={`/mission/${next.id}`} className={`${buttonClass("brass")} flex-1`}>
                [ NEXT: BAB {String(next.chapter).padStart(2, "0")} {next.id.toUpperCase()} ]
              </Link>
            ) : null}
            <Link href="/primbon" className={`${buttonClass("ghost")} ${next ? "" : "flex-1"}`}>
              [ BACK TO PRIMBON ]
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
