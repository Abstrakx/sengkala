import { HeroSummonForm } from "@/components/entry/hero-summon-form";
import { MissionGrid } from "@/components/entry/mission-grid";
import { Sprite } from "@/components/ui/sprite";

/** Screen 01: Entry Gate (Kitab Primbon). */
export default function EntryGatePage() {
  return (
    <>
      <section className="relative border-2 border-brass bg-ebony p-7">
        <Sprite
          src="/sprites/gunungan-wayang.jpg"
          alt="Gunungan wayang crest"
          size={178}
          className="absolute right-6 top-4 hidden h-[178px] w-[178px] lg:block"
          priority
        />
        <p className="font-mono text-xs font-bold tracking-[0.12em] text-brass">
          JAVANESE DARK FOLKLORE SECURITY SANDBOX | KIROWEEN COSTUME CONTEST
        </p>
        <h1 className="mt-3 max-w-[1040px] font-mono text-[29px] font-bold leading-tight">
          RUWAT CURSED LEGACY CODE. VERIFY EVERY PATCH LIVE.
        </h1>
        <p className="mt-3 max-w-[960px] text-sm text-sandstone">
          Open a haunted case from Kitab Primbon for instant 1-click play, or summon your own
          public GitHub file to trace its Rajah taint graph.
        </p>
        <div className="mt-8 lg:pr-[200px]">
          <HeroSummonForm />
        </div>
      </section>

      <h2 className="mb-5 mt-8 font-mono text-sm font-bold tracking-[0.1em] text-brass">
        KITAB PRIMBON: 4 JAVANESE CURSES (1-CLICK PLAYABLE)
      </h2>
      <MissionGrid />
    </>
  );
}
