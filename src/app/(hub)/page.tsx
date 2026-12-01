import Link from "next/link";
import { BestiaryGrid } from "@/components/lore/bestiary-grid";
import { buttonClass } from "@/components/ui/button";
import { Sprite } from "@/components/ui/sprite";
import {
  CLOSING,
  ENGINE_STEPS,
  HERO,
  LEXICON,
  SECTIONS,
  type EngineTone,
  type LexiconTone,
} from "@/content/lore";

const LEXICON_STYLE: Record<LexiconTone, { box: string; tag: string }> = {
  jade: { box: "border-jade bg-jade-wash", tag: "text-jade-light" },
  brass: { box: "border-brass bg-ebony", tag: "text-brass" },
  plain: { box: "border-bronze-bright bg-ebony", tag: "text-crimson-light" },
};

const ENGINE_STYLE: Record<EngineTone, { box: string; title: string }> = {
  plain: { box: "border-bronze-bright bg-ebony", title: "text-brass" },
  crimson: { box: "border-crimson bg-[#231514]", title: "text-crimson-light" },
  jade: { box: "border-jade bg-jade-wash", title: "text-jade-light" },
};

function SectionHeading({ children }: { children: string }) {
  return <h2 className="mb-5 font-mono text-sm font-bold tracking-[0.1em] text-brass">{children}</h2>;
}

/** Screen 00: Landing and Javanese folklore archive. */
export default function LorePage() {
  return (
    <>
      {/* Opening: manifesto on the left, cultural note on the right */}
      <section className="grid grid-cols-1 gap-6 border-2 border-brass bg-ebony p-9 lg:grid-cols-[minmax(0,1fr)_430px]">
        <div>
          <p className="font-mono text-xs font-bold tracking-[0.12em] text-brass">{HERO.kicker}</p>
          <h1 className="mt-5 font-mono text-[32px] font-bold leading-[1.45] sm:text-[36px]">
            {HERO.headline[0]}
            <br />
            {HERO.headline[1]}
          </h1>
          <p className="mt-5 max-w-[820px] text-sm leading-6 text-parchment">{HERO.body}</p>
          <div className="mt-8 flex flex-wrap gap-4">
            <Link href="/primbon" className={`${buttonClass("brass")} h-[52px] min-w-[280px] text-sm`}>
              [ ENTER KITAB PRIMBON ]
            </Link>
            <Link href="/mission/tuyul" className={`${buttonClass("crimson")} h-[52px] min-w-[270px] text-sm`}>
              [ PLAY BAB 01: TUYUL ]
            </Link>
          </div>
          <p className="mt-6 font-mono text-[11px] text-sandstone">{HERO.footnote}</p>
        </div>

        <aside
          aria-label="Cultural note"
          className="flex flex-col items-center border border-bronze-bright bg-obsidian p-5"
        >
          <Sprite
            src="/sprites/gunungan-wayang.jpg"
            alt="Gunungan wayang crest"
            size={200}
            className="h-[200px] w-[200px]"
            priority
          />
          <p className="mt-4 self-start font-mono text-[11px] font-bold text-brass">{HERO.culturalLabel}</p>
          <p className="mt-2 text-xs leading-5 text-parchment">{HERO.culturalBody}</p>
        </aside>
      </section>

      {/* Part I: bestiary */}
      <section aria-labelledby="bestiary" className="mt-9">
        <h2 id="bestiary" className="sr-only">
          The Javanese Bestiary
        </h2>
        <SectionHeading>{SECTIONS.bestiary}</SectionHeading>
        <BestiaryGrid />
      </section>

      {/* Part II: lexicon */}
      <section aria-labelledby="lexicon" className="mt-9">
        <h2 id="lexicon" className="sr-only">
          Javanese Lexicon
        </h2>
        <SectionHeading>{SECTIONS.lexicon}</SectionHeading>
        <ul className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
          {LEXICON.map((term) => {
            const style = LEXICON_STYLE[term.tone];
            return (
              <li key={term.title} className={`flex flex-col border-[1.5px] p-5 ${style.box}`}>
                <div className="flex items-center gap-4">
                  {term.sprite ? (
                    <Sprite src={term.sprite} alt="" size={88} className="h-[88px] w-[88px] shrink-0" />
                  ) : null}
                  <div>
                    <p className={`font-mono text-[10px] font-bold ${style.tag}`}>{term.tag}</p>
                    <h3 className="mt-2 font-mono text-lg font-bold">{term.title}</h3>
                    {term.inApp ? (
                      <p className="mt-2 font-mono text-[11px] font-bold text-jade-light">{term.inApp}</p>
                    ) : null}
                  </div>
                </div>
                <p className="mt-5 text-[13px] leading-5 text-parchment">{term.body}</p>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="batik-trim -mx-8 mt-9" aria-hidden="true" />

      {/* Part III: engine */}
      <section aria-labelledby="engine" className="mt-9">
        <h2 id="engine" className="sr-only">
          How the Exorcism Engine Works
        </h2>
        <SectionHeading>{SECTIONS.engine}</SectionHeading>
        <ol className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
          {ENGINE_STEPS.map((step) => {
            const style = ENGINE_STYLE[step.tone];
            return (
              <li key={step.title} className={`border p-4 ${style.box}`}>
                <h3 className={`font-mono text-[13px] font-bold ${style.title}`}>{step.title}</h3>
                <p className="mt-3 text-xs leading-5 text-parchment">{step.body}</p>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Closing action bar */}
      <section
        aria-label="Get started"
        className="mt-9 flex flex-col gap-6 border-2 border-brass bg-ebony p-8 lg:flex-row lg:items-center"
      >
        <div className="flex-1">
          <h2 className="font-mono text-xl font-bold">{CLOSING.title}</h2>
          <p className="mt-3 text-sm text-sandstone">{CLOSING.sub}</p>
        </div>
        <div className="flex flex-wrap gap-4">
          <Link href="/primbon" className={`${buttonClass("brass")} h-[52px] min-w-[240px] text-sm`}>
            [ OPEN KITAB PRIMBON ]
          </Link>
          <Link href="/summon" className={`${buttonClass("outline")} h-[52px] min-w-[220px] text-sm`}>
            [ TRY SUMMON MODE ]
          </Link>
        </div>
      </section>
    </>
  );
}
