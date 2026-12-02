import { Suspense } from "react";
import { SummonWorkbench } from "@/components/summon/summon-workbench";
import { Sprite } from "@/components/ui/sprite";

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

/** Reads `?url=` at request time, so it must sit inside Suspense (Cache Components). */
async function SummonForm({ searchParams }: { searchParams: SearchParams }) {
  const { url } = await searchParams;
  return <SummonWorkbench initialUrl={typeof url === "string" ? url : ""} />;
}

/** Screen 02: Summon Mode (GitHub URL and raw snippet). */
export default function SummonPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
      <Suspense
        fallback={
          <p className="border-2 border-brass bg-ebony p-6 font-mono text-xs text-brass-light">
            Preparing the altar...
          </p>
        }
      >
        <SummonForm searchParams={searchParams} />
      </Suspense>

      <aside className="flex flex-col gap-4 border-2 border-brass bg-ebony p-6">
        <Sprite src="/sprites/primbon-book.jpg" alt="Kitab Primbon grimoire" size={140} className="mx-auto h-[140px] w-[140px]" />
        <h2 className="font-mono text-sm font-bold text-brass">DUAL SAFETY VERIFICATION</h2>
        <div className="border border-jade bg-jade-wash p-4 text-xs leading-5">
          <p className="font-mono font-bold text-jade-light">[1] LIVE CLIENT SANDBOX (JS / jQuery)</p>
          <p className="mt-1 text-sandstone">
            Runs real exploit payloads inside an isolated browser iframe with a strict timeout. No code
            ever executes on the server.
          </p>
        </div>
        <div className="border border-bronze-bright bg-ebony-deep p-4 text-xs leading-5">
          <p className="font-mono font-bold text-parchment">[2] STATIC RITUAL (PHP / Python / Other)</p>
          <p className="mt-1 text-sandstone">
            Analyzes AST and taint patterns plus an AI patch audit, without running untrusted code on any
            server.
          </p>
        </div>
      </aside>
    </div>
  );
}
