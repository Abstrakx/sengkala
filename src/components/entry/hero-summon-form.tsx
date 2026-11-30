"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { buttonClass } from "@/components/ui/button";

const GITHUB_URL = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+/i;

/**
 * Hero input that hands a GitHub URL to Summon Mode.
 * Only the format is checked here. Host validation and fetching happen in the Summon pipeline.
 */
export function HeroSummonForm() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const url = value.trim();
    if (!GITHUB_URL.test(url)) {
      setError("Enter a public github.com repo or file URL, or use Paste Snippet.");
      return;
    }
    setError(null);
    router.push(`/summon?url=${encodeURIComponent(url)}`);
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-2">
      <div className="flex flex-wrap items-stretch gap-4">
        <label htmlFor="hero-url" className="sr-only">
          Public GitHub URL
        </label>
        <input
          id="hero-url"
          type="url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "hero-url-error" : undefined}
          placeholder="https://github.com/owner/legacy-repo/blob/main/app.js"
          className="h-12 min-w-[280px] flex-1 border-2 border-bronze-input bg-obsidian px-4 font-mono text-[13px] text-parchment placeholder:text-sandstone-dim"
        />
        <button type="submit" className={`${buttonClass("brass")} min-w-[210px] text-sm`}>
          [ SUMMON CODE ]
        </button>
        <Link href="/summon#paste" className={`${buttonClass("ghost")} min-w-[196px]`}>
          [ PASTE SNIPPET ]
        </Link>
      </div>
      {error ? (
        <p id="hero-url-error" role="alert" className="font-mono text-xs text-crimson-light">
          {error}
        </p>
      ) : null}
    </form>
  );
}
