"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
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

  return (
    <header className="flex min-h-16 flex-wrap items-center gap-x-6 gap-y-2 border-b border-bronze bg-ebony-deep px-4 py-2 sm:px-8">
      <Link href="/" className="flex items-center gap-3">
        <Sprite src="/sprites/ruwatan-seal.jpg" alt="Ruwatan seal" size={42} priority />
        <span className="flex flex-col leading-none">
          <span className="font-mono text-xl font-bold tracking-[0.1em]">SENGKALA</span>
          <span
            lang="jv-Java"
            aria-hidden="true"
            className="mt-1 font-javanese text-[12px] tracking-[0.06em] text-brass"
          >
            ꦱꦼꦁꦏꦭ
          </span>
        </span>
      </Link>

      <nav aria-label="Primary" className="flex flex-wrap items-center gap-2 lg:ml-8 lg:gap-3">
        {TABS.map((tab) => {
          const active = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={
                active
                  ? "flex h-[34px] items-center border-[1.5px] border-brass bg-brass-wash px-4 font-mono text-[13px] font-bold text-brass-light"
                  : "flex h-[34px] items-center px-3 font-mono text-[13px] font-bold text-sandstone hover:text-parchment"
              }
            >
              {active ? `[ ${tab.label} ]` : tab.label}
            </Link>
          );
        })}
      </nav>

      <div
        className="ml-auto flex h-[38px] items-center gap-2 border-[1.5px] border-jade bg-jade-wash px-2 font-mono text-xs font-bold text-jade-light"
        role="status"
      >
        <Sprite src="/sprites/pedupaan-kemenyan.jpg" alt="" size={28} />
        DIRUWAT: {cleansed.length} / {MISSIONS.length} SENGKALA
      </div>
    </header>
  );
}
