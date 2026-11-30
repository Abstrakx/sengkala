// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Satu sumber gaya tombol agar <button> dan <Link> terlihat sama (sudut 0px, bracket).

export type ButtonVariant = "brass" | "ghost" | "outline" | "crimson" | "jade";

const BASE =
  "inline-flex items-center justify-center font-mono font-bold uppercase tracking-wide border-2 transition-colors disabled:cursor-not-allowed disabled:opacity-50";

const VARIANTS: Record<ButtonVariant, string> = {
  brass: "bg-brass text-obsidian border-parchment hover:bg-brass-light",
  ghost: "bg-ebony-raised text-parchment border-bronze-ghost hover:border-sandstone",
  outline: "bg-ebony-raised text-brass-light border-brass hover:bg-brass-wash",
  crimson: "bg-crimson text-parchment border-parchment hover:bg-crimson-light hover:text-obsidian",
  jade: "bg-jade-wash text-jade-light border-jade hover:bg-jade hover:text-obsidian",
};

/** Class string for a bracketed pixel button. */
export function buttonClass(variant: ButtonVariant, size: "sm" | "md" = "md"): string {
  const sizing = size === "sm" ? "h-9 px-4 text-xs" : "h-12 px-6 text-[13px]";
  return `${BASE} ${VARIANTS[variant]} ${sizing}`;
}
