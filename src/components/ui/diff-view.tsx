import type { DiffLine } from "@/lib/diff";

const ROW: Record<DiffLine["kind"], string> = {
  same: "text-sandstone-dim",
  removed: "bg-crimson-wash text-crimson-light border-l-2 border-crimson",
  added: "bg-jade-wash text-jade-light border-l-2 border-jade",
};

const MARK: Record<DiffLine["kind"], string> = { same: " ", removed: "-", added: "+" };

/** Renders diff lines as plain text. Never uses innerHTML, so source code stays inert. */
export function DiffView({ lines, empty }: { lines: DiffLine[]; empty: string }) {
  if (lines.length === 0) {
    return <p className="p-4 font-mono text-xs text-sandstone">{empty}</p>;
  }
  return (
    <pre className="overflow-x-auto py-2 font-mono text-xs leading-6">
      {lines.map((line, index) => (
        <div key={index} className={`flex gap-3 px-3 ${ROW[line.kind]}`}>
          <span className="w-8 shrink-0 select-none text-right opacity-70">
            {String(line.newLine ?? line.oldLine ?? "").padStart(2, "0")}
          </span>
          <span className="w-3 shrink-0 select-none">{MARK[line.kind]}</span>
          <span className="whitespace-pre">{line.text}</span>
        </div>
      ))}
    </pre>
  );
}
