import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Workspace } from "@/components/workspace/workspace";
import { getMission, MISSIONS } from "@/missions";

export function generateStaticParams() {
  return MISSIONS.map((m) => ({ id: m.id }));
}

function WorkspaceShellFallback() {
  return (
    <div className="min-h-screen bg-obsidian text-parchment">
      <div className="h-14 border-b border-bronze bg-ebony-deep px-5 flex items-center">
        <span className="font-mono text-sm font-bold text-brass">
          SENGKALA / LOADING CURSE...
        </span>
      </div>
      <div className="batik-trim" aria-hidden="true" />
      <div className="grid grid-cols-1 lg:grid-cols-[35%_40%_25%] min-h-[calc(100vh-76px)]">
        <div className="border-r border-bronze bg-ebony-deep p-5 font-mono text-xs text-sandstone">
          Tracing Rajah taint graph...
        </div>
        <div className="border-r border-bronze bg-obsidian p-5 font-mono text-xs text-sandstone">
          Preparing code altar...
        </div>
        <div className="bg-ebony-deep p-5 font-mono text-xs text-sandstone">
          Summoning AI mentor...
        </div>
      </div>
    </div>
  );
}

async function MissionWorkspace({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const mission = getMission(id);
  if (!mission) notFound();
  return <Workspace mission={mission} />;
}

/** Screen 03: Exorcism Workspace for one curated curse. */
export default function MissionPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<WorkspaceShellFallback />}>
      <MissionWorkspace params={params} />
    </Suspense>
  );
}
