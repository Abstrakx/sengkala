import Link from "next/link";
import { MissionGrid } from "@/components/entry/mission-grid";
import { buttonClass } from "@/components/ui/button";
import { Sprite } from "@/components/ui/sprite";

/** Screen 01: Entry Gate (Kitab Primbon). */
export default function EntryGatePage() {
  return (
    <>
      <section className="flex flex-col justify-between gap-6 border-2 border-brass bg-ebony p-6 sm:flex-row sm:items-center">
        <div className="max-w-[820px]">
          <p className="font-mono text-xs font-bold tracking-[0.12em] text-brass">
            KITAB PRIMBON | CURATED SECURITY WORKBOOK
          </p>
          <h1 className="mt-2 font-mono text-2xl font-bold leading-tight sm:text-[28px]">
            RUWAT CURSED LEGACY CODE. VERIFY EVERY PATCH LIVE.
          </h1>
          <p className="mt-2 text-sm text-sandstone">
            Pick a haunted chapter below for instant 1-click play, or switch to Summon Mode to scan
            your own public GitHub repository.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-4">
          <Link href="/summon" className={buttonClass("ghost", "sm")}>
            [ SUMMON GITHUB REPO ]
          </Link>
          <Sprite
            src="/sprites/gunungan-wayang.jpg"
            alt="Gunungan wayang crest"
            size={96}
            className="hidden h-24 w-24 lg:block"
            priority
          />
        </div>
      </section>

      <h2 className="mb-5 mt-7 font-mono text-sm font-bold tracking-[0.1em] text-brass">
        KITAB PRIMBON: 4 JAVANESE CURSES (1-CLICK PLAYABLE)
      </h2>
      <MissionGrid />
    </>
  );
}
