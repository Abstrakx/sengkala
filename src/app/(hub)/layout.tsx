import { Navbar } from "@/components/nav/navbar";

/** Layout for hub screens: Entry Gate, Summon Mode, and the ledger. */
export default function HubLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Navbar />
      <div className="batik-trim" aria-hidden="true" />
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-8 py-8">{children}</main>
    </>
  );
}
