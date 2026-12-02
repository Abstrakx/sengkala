import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Noto_Sans_Javanese } from "next/font/google";
import "./globals.css";

const jetbrains = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const javanese = Noto_Sans_Javanese({
  variable: "--font-noto-javanese",
  subsets: ["javanese"],
  weight: ["400", "700"],
});

export const metadata: Metadata = {
  title: "Sengkala | Javanese Security Sandbox",
  description:
    "Ruwat cursed legacy code. Trace taint paths, patch the flaw, and verify every fix live in a sandbox.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${jetbrains.variable} ${inter.variable} ${javanese.variable} h-full antialiased`}
    >
      <body
        suppressHydrationWarning
        className="min-h-full flex flex-col bg-obsidian text-parchment"
      >
        {children}
      </body>
    </html>
  );
}
