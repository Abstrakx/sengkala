import { notFound } from "next/navigation";
import { Postmortem } from "@/components/postmortem/postmortem";
import { getMission, MISSIONS } from "@/missions";

export function generateStaticParams() {
  return MISSIONS.map((m) => ({ id: m.id }));
}

/** Screen 04: Ruwatan complete and security postmortem. */
export default async function PostmortemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const mission = getMission(id);
  if (!mission) notFound();
  return <Postmortem mission={mission} />;
}
