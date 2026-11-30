"use client";

import { useState, type FormEvent } from "react";
import { buttonClass } from "@/components/ui/button";
import { Sprite } from "@/components/ui/sprite";
import { summonRepo, summonSnippet, type SuspectFile } from "@/lib/summon-client";

type Phase =
  | { name: "idle" }
  | { name: "loading"; label: string }
  | { name: "error"; message: string }
  | { name: "results"; files: SuspectFile[] };

const GITHUB_URL = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+/i;

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong while summoning.";
}

/** Left panel of Screen 02: repo URL, suspect files, and the raw snippet box. */
export function SummonPanel({ initialUrl }: { initialUrl: string }) {
  const [url, setUrl] = useState(initialUrl);
  const [snippet, setSnippet] = useState("");
  const [urlError, setUrlError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>({ name: "idle" });

  async function run(label: string, task: () => Promise<SuspectFile[]>) {
    setPhase({ name: "loading", label });
    try {
      setPhase({ name: "results", files: await task() });
    } catch (error) {
      setPhase({ name: "error", message: messageOf(error) });
    }
  }

  function onScanRepo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = url.trim();
    if (!GITHUB_URL.test(value)) {
      setUrlError("Enter a public github.com repo or file URL.");
      return;
    }
    setUrlError(null);
    void run("Scanning repo for curses...", () => summonRepo(value));
  }

  function onScanSnippet(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (snippet.trim() === "") return;
    void run("Tracing the Rajah...", () => summonSnippet(snippet));
  }

  const busy = phase.name === "loading";

  return (
    <div className="flex flex-col gap-5 border-2 border-brass bg-ebony p-6">
      <div>
        <p className="font-mono text-[11px] font-bold tracking-[0.12em] text-brass">
          ALTAR SUMMON | PUBLIC GITHUB REPO OR RAW CODE SNIPPET
        </p>
        <h1 className="mt-2 font-mono text-xl font-bold">SUMMON REAL LEGACY CODE FOR INSTANT CURSE AUDIT</h1>
      </div>

      <form onSubmit={onScanRepo} noValidate className="flex flex-wrap items-stretch gap-3">
        <label htmlFor="repo-url" className="sr-only">
          Public GitHub URL
        </label>
        <input
          id="repo-url"
          type="url"
          autoComplete="off"
          spellCheck={false}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          aria-invalid={urlError ? true : undefined}
          aria-describedby={urlError ? "repo-url-error" : undefined}
          placeholder="https://github.com/owner/repo"
          className="h-12 min-w-[260px] flex-1 border-2 border-brass bg-obsidian px-4 font-mono text-[13px]"
        />
        <button type="submit" disabled={busy} className={buttonClass("outline")}>
          [ SCAN REPO ]
        </button>
        {urlError ? (
          <p id="repo-url-error" role="alert" className="w-full font-mono text-xs text-crimson-light">
            {urlError}
          </p>
        ) : null}
      </form>

      <section aria-label="Suspect files" aria-live="polite">
        <h2 className="font-mono text-[11px] font-bold tracking-wide text-brass">
          SUSPECT FILES (CLICK TO LAUNCH EXORCISM)
        </h2>

        {phase.name === "idle" ? (
          <p className="mt-3 border border-bronze-bright p-4 font-mono text-xs text-sandstone">
            No repo summoned yet. Paste a GitHub URL above to list its most suspect files.
          </p>
        ) : null}

        {phase.name === "loading" ? (
          <p className="mt-3 border border-brass bg-brass-wash p-4 font-mono text-xs text-brass-light">
            {phase.label}
          </p>
        ) : null}

        {phase.name === "error" ? (
          <p role="alert" className="mt-3 border border-crimson bg-crimson-wash p-4 font-mono text-xs text-crimson-light">
            {phase.message}
          </p>
        ) : null}

        {phase.name === "results" && phase.files.length === 0 ? (
          <p className="mt-3 border border-jade bg-jade-wash p-4 font-mono text-xs text-jade-light">
            No suspect files found. This repo looks clean to the Rajah.
          </p>
        ) : null}

        {phase.name === "results" && phase.files.length > 0 ? (
          <ul className="mt-3 flex flex-col gap-3">
            {phase.files.map((file) => (
              <li key={file.path} className="flex items-center gap-4 border-2 border-crimson bg-ebony-deep p-3">
                <Sprite src="/sprites/santet.jpg" alt="" size={48} className="h-12 w-12 shrink-0" />
                <div className="min-w-0 flex-1">
                  {/* Plain text only: repo content is untrusted and never rendered as HTML. */}
                  <p className="truncate font-mono text-sm font-bold">{file.path}</p>
                  <p className="font-mono text-[11px] text-sandstone">{file.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <form id="paste" onSubmit={onScanSnippet} className="scroll-mt-4 border border-bronze-bright bg-obsidian p-4">
        <label htmlFor="snippet" className="font-mono text-[11px] font-bold text-brass">
          OR PASTE RAW JAVASCRIPT / JQUERY SNIPPET DIRECTLY
        </label>
        <textarea
          id="snippet"
          value={snippet}
          onChange={(e) => setSnippet(e.target.value)}
          spellCheck={false}
          rows={6}
          placeholder={"// Drop any vulnerable snippet here to generate a custom Rajah taint graph\n// and run a live Ruwatan exploit test in your browser."}
          className="mt-2 w-full resize-y border border-bronze-bright bg-ebony-deep p-3 font-mono text-xs"
        />
        <button type="submit" disabled={busy || snippet.trim() === ""} className={`${buttonClass("brass", "sm")} mt-3`}>
          [ SCAN SNIPPET ]
        </button>
      </form>
    </div>
  );
}
