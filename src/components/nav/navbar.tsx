"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { buttonClass } from "@/components/ui/button";
import { useCleansed } from "@/lib/progress";
import { MISSIONS } from "@/missions";
import { Sprite } from "@/components/ui/sprite";

const TABS = [
  { href: "/", label: "LORE & ARCHIVE" },
  { href: "/primbon", label: "KITAB PRIMBON" },
  { href: "/summon", label: "SUMMON CODE" },
  { href: "/ledger", label: "CATATAN RUWATAN" },
] as const;

/** Top navigation shared by the hub screens: Lore, Entry Gate, Summon Mode, and the ledger. */
export function Navbar() {
  const pathname = usePathname();
  const cleansed = useCleansed();
  const onLanding = pathname === "/";

  return (
    <header className="flex h-16 items-center gap-6 border-b border-bronze bg-ebony-deep px-8">
      <Link href="/" className="flex items-center gap-3">
        <Sprite src="/sprites/ruwatan-seal.jpg" alt="Ruwatan seal" size={42} priority />
        <span className="font-mono text-xl font-bold tracking-[0.1em]">SENGKALA</span>
      </Link>

      <nav aria-label="Primary" className="ml-10 flex flex-wrap items-center gap-3">
        {TABS.map((tab) => {
          const active = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={
                active
                  ? "flex h-[34px] items-center border-[1.5px] border-brass bg-brass-wash px-5 font-mono text-[13px] font-bold text-brass-light"
                  : "flex h-[34px] items-center px-4 font-mono text-[13px] font-bold text-sandstone hover:text-parchment"
              }
            >
              {active ? `[ ${tab.label} ]` : tab.label}
            </Link>
          );
        })}
      </nav>

      {onLanding ? (
        <Link href="/mission/tuyul" className={`${buttonClass("crimson", "sm")} ml-auto h-[38px]`}>
          [ PLAY BAB 01: TUYUL ]
        </Link>
      ) : (
        <div
          className="ml-auto flex h-[38px] items-center gap-2 border-[1.5px] border-jade bg-jade-wash px-2 font-mono text-xs font-bold text-jade-light"
          role="status"
        >
          <Sprite src="/sprites/pedupaan-kemenyan.jpg" alt="" size={28} />
          DIRUWAT: {cleansed.length} / {MISSIONS.length} SENGKALA
        </div>
      )}
    </header>
  );
}
