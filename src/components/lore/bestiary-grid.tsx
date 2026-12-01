"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { Sprite } from "@/components/ui/sprite";
import { BESTIARY, type BestiaryEntry } from "@/content/lore";

type VideoState = "loading" | "ready" | "error";

/**
 * Part I of the landing page. Each card opens its folklore clip in a modal
 * (native <dialog>: Esc closes, focus is trapped and returned to the card button).
 */
export function BestiaryGrid() {
  const [active, setActive] = useState<BestiaryEntry | null>(null);
  const [videoState, setVideoState] = useState<VideoState>("loading");
  const [attempt, setAttempt] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (active && !dialog.open) dialog.showModal();
    if (!active && dialog.open) dialog.close();
  }, [active]);

  // showModal() does not lock page scroll, so do it here while the modal is open.
  useEffect(() => {
    if (!active) return;
    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = previous;
    };
  }, [active]);

  function open(entry: BestiaryEntry) {
    setVideoState("loading");
    setActive(entry);
  }

  return (
    <>
      <ul className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {BESTIARY.map((entry) => (
          <li
            key={entry.id}
            className={`flex flex-col gap-5 border-2 bg-ebony p-5 sm:flex-row ${
              entry.id === "genderuwo" ? "border-brass" : "border-crimson"
            }`}
          >
            <div className="flex h-[190px] w-[190px] shrink-0 items-center justify-center bg-obsidian">
              <Sprite src={`/sprites/${entry.id}.jpg`} alt={`${entry.id} sprite`} size={190} className="h-full w-full" />
            </div>
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="font-mono text-[11px] font-bold text-crimson-light">
                BAB {String(entry.chapter).padStart(2, "0")} | {entry.tag}
              </p>
              <h3 className="mt-2 font-mono text-xl font-bold">{entry.title}</h3>
              <p className="mt-3 text-[13px] leading-5 text-[#d6cfc4]">
                <span className="font-semibold text-parchment">Folklore Origin:</span> {entry.folkloreOrigin}
                <br />
                <span className="font-semibold text-parchment">Security Parallel:</span> {entry.securityParallel}
              </p>
              <button
                type="button"
                onClick={() => open(entry)}
                aria-haspopup="dialog"
                className={`${buttonClass(entry.id === "tuyul" ? "crimson" : "outline", "sm")} mt-4 self-start`}
              >
                {entry.watchCta}
              </button>
            </div>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialogRef}
        aria-labelledby="lore-dialog-title"
        onClose={() => setActive(null)}
        // A click on the dialog element itself (not its content) is a click on the backdrop.
        onClick={(event) => {
          if (event.target === event.currentTarget) setActive(null);
        }}
        className="lore-dialog m-auto w-[min(960px,calc(100vw-2rem))] max-h-[calc(100vh-2rem)] overflow-y-auto border-2 border-brass bg-ebony p-0 text-parchment"
      >
        {active ? (
          <div className="flex flex-col">
            <div className="flex items-start gap-4 border-b border-bronze p-4">
              <div className="flex-1">
                <p className="font-mono text-[11px] font-bold text-crimson-light">
                  BAB {String(active.chapter).padStart(2, "0")} | {active.tag}
                </p>
                <h2 id="lore-dialog-title" className="mt-1 font-mono text-lg font-bold">
                  {active.title}
                </h2>
              </div>
              <button type="button" onClick={() => setActive(null)} className={buttonClass("ghost", "sm")}>
                [ CLOSE ]
              </button>
            </div>

            <div className="relative aspect-video w-full bg-obsidian">
              {/* key restarts the clip when another legend is opened or the load is retried. */}
              <video
                key={`${active.video}-${attempt}`}
                src={active.video}
                controls
                autoPlay
                playsInline
                preload="metadata"
                aria-label={`${active.title} folklore video`}
                onCanPlay={() => setVideoState("ready")}
                onError={() => setVideoState("error")}
                className="h-full w-full"
              />
              {videoState === "loading" ? (
                <p
                  role="status"
                  className="pointer-events-none absolute inset-0 flex items-center justify-center bg-obsidian font-mono text-xs text-brass-light"
                >
                  Lighting the kemenyan (loading video)...
                </p>
              ) : null}
              {videoState === "error" ? (
                <div
                  role="alert"
                  className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-obsidian p-6 text-center"
                >
                  <p className="font-mono text-sm font-bold text-crimson-light">The legend could not be played.</p>
                  <p className="text-xs text-sandstone">
                    The video failed to load. The folklore text on the card tells the same story.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setVideoState("loading");
                      setAttempt((n) => n + 1);
                    }}
                    className={buttonClass("outline", "sm")}
                  >
                    [ TRY AGAIN ]
                  </button>
                </div>
              ) : null}
            </div>

            <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
              <p className="flex-1 text-[13px] leading-5 text-[#d6cfc4]">{active.securityParallel}</p>
              <Link href={`/mission/${active.id}`} className={`${buttonClass("brass")} shrink-0`}>
                {active.cta}
              </Link>
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
