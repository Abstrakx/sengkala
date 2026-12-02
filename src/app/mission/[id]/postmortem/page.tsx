import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Postmortem } from "@/components/postmortem/postmortem";
import { getMission, MISSIONS } from "@/missions";

export function generateStaticParams() {
  return MISSIONS.map((m) => ({ id: m.id }));
}

function PostmortemShellFallback() {
  return (
    <div className="flex min-h-screen flex-col bg-[#0b1411] text-parchment">
      <header className="flex h-12 items-center gap-4 border-b border-jade bg-ebony-deep px-6">
        <span className="font-mono text-xs font-bold text-brass">
          SENGKALA / POSTMORTEM RUWATAN
        </span>
      </header>
      <div className="batik-trim" aria-hidden="true" />
      <div className="grid flex-1 grid-cols-1 gap-6 p-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <section className="border-2 border-jade bg-jade-wash/40 p-6 font-mono text-xs text-sandstone">
          Verifying cleansed Rajah map...
        </section>
        <section className="border-2 border-jade bg-ebony p-6 font-mono text-xs text-sandstone">
          Preparing security postmortem...
        </section>
      </div>
    </div>
  );
}

async function MissionPostmortem({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const mission = getMission(id);
  if (!mission) notFound();
  return <Postmortem mission={mission} />;
}

/** Screen 04: Ruwatan complete and security postmortem. */
export default function PostmortemPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<PostmortemShellFallback />}>
      <MissionPostmortem params={params} />
    </Suspense>
  );
}
