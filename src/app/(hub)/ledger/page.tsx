import { LedgerList } from "@/components/entry/ledger-list";

/** Catatan Ruwatan: the learner's record of cleansed curses. */
export default function LedgerPage() {
  return (
    <>
      <p className="font-mono text-xs font-bold tracking-[0.12em] text-brass">CATATAN RUWATAN</p>
      <h1 className="mt-2 font-mono text-2xl font-bold">YOUR LEDGER OF CLEANSED SENGKALA</h1>
      <p className="mt-2 max-w-2xl text-sm text-sandstone">
        Progress is stored in this browser only. Nothing is sent to a server.
      </p>
      <LedgerList />
    </>
  );
}
