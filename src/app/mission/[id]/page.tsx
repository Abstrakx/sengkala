import { notFound } from "next/navigation";
import { Workspace } from "@/components/workspace/workspace";
import { getMission, MISSIONS } from "@/missions";

export function generateStaticParams() {
  return MISSIONS.map((m) => ({ id: m.id }));
}

/** Screen 03: Exorcism Workspace for one curated curse. */
export default async function MissionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const mission = getMission(id);
  if (!mission) notFound();
  return <Workspace mission={mission} />;
}
