import type { SpiritId } from "@/missions/types";

// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Copy halaman Lore & Archive (Figma node 550). Disimpan sebagai data agar mudah diaudit
// (tanpa em dash, tanpa klaim palsu) dan dites.

export interface BestiaryEntry {
  id: SpiritId;
  chapter: number;
  /** e.g. "CWE-79: DOM-BASED XSS (jQuery .html())" */
  tag: string;
  title: string;
  folkloreOrigin: string;
  securityParallel: string;
  /** Card button: opens the folklore video. */
  watchCta: string;
  /** Button inside the video modal: starts the mission. */
  cta: string;
  /** Folklore clip served from /public/video. */
  video: string;
}

export const BESTIARY: readonly BestiaryEntry[] = [
  {
    id: "tuyul",
    chapter: 1,
    tag: "CWE-79: DOM-BASED XSS (jQuery .html())",
    title: "TUYUL (THE SILENT PILFERER)",
    folkloreOrigin:
      "In Javanese oral tradition, Tuyul is a small spirit bound to slip unnoticed into homes and quietly steal wealth for its master.",
    securityParallel:
      "Mirrors unsanitized .html() sinks where injected scripts silently exfiltrate session cookies without breaking the visible page.",
    watchCta: "[ WATCH THE TUYUL LEGEND ]",
    cta: "[ FACE TUYUL IN BAB 01 ]",
    video: "/video/tuyul-folklore.mp4",
  },
  {
    id: "santet",
    chapter: 2,
    tag: "CWE-95: EVAL() / CODE INJECTION",
    title: "SANTET (REMOTE HEX MEDIUM)",
    folkloreOrigin:
      "Javanese folk belief describing covert harm transmitted from afar through an unsuspecting medium (treated respectfully as cultural history).",
    securityParallel:
      "Mirrors eval() and new Function(), where untrusted remote strings execute arbitrary code inside your runtime.",
    watchCta: "[ WATCH THE SANTET LEGEND ]",
    cta: "[ FACE SANTET IN BAB 02 ]",
    video: "/video/santet-folklore.mp4",
  },
  {
    id: "banaspati",
    chapter: 3,
    tag: "CWE-89: RAW SQL INJECTION",
    title: "BANASPATI (SPECTRAL FLAME)",
    folkloreOrigin:
      "A fierce Javanese fire spirit said to drift through forests and scorch anything standing in its path.",
    securityParallel:
      "Mirrors string-concatenated SQL queries (' OR '1'='1) that burn straight through login gates and expose entire database tables.",
    watchCta: "[ WATCH THE BANASPATI LEGEND ]",
    cta: "[ FACE BANASPATI IN BAB 03 ]",
    video: "/video/banaspati-folklore.mp4",
  },
  {
    id: "genderuwo",
    chapter: 4,
    tag: "CWE-1321: PROTOTYPE POLLUTION",
    title: "GENDERUWO (THE SHAPESHIFTER)",
    folkloreOrigin:
      "A towering Javanese shadow spirit known for taking the appearance of a trusted family member to enter a house unchallenged.",
    securityParallel:
      "Mirrors unguarded recursive object merges where __proto__ payloads forge admin privileges across Object.prototype.",
    watchCta: "[ WATCH THE GENDERUWO LEGEND ]",
    cta: "[ FACE GENDERUWO IN BAB 04 ]",
    video: "/video/genderuwo-folklore.mp4",
  },
];

export type LexiconTone = "jade" | "brass" | "plain";

export interface LexiconEntry {
  tag: string;
  title: string;
  inApp?: string;
  body: string;
  /** Sprite shown beside the title, when the term has one. */
  sprite?: string;
  tone: LexiconTone;
}

export const LEXICON: readonly LexiconEntry[] = [
  {
    tag: "CEREMONY | WAYANG MURWAKALA",
    title: "RUWATAN",
    inApp: "In App: Dual-Gate Verification",
    body: "A Javanese purification ritual rooted in the Wayang play Murwakala (protecting people from Batara Kala's misfortune). In Sengkala, pressing Perform Ruwatan runs both Functional and Exploit gates to cleanse the vulnerability.",
    sprite: "/sprites/ruwatan-seal.jpg",
    tone: "jade",
  },
  {
    tag: "MANUSCRIPT | JAVANESE ALMANAC",
    title: "KITAB PRIMBON",
    inApp: "In App: Curated Mission Archive",
    body: "Historically a traditional Javanese compendium of calendars, omens, and daily calculations rather than a dark spellbook. Sengkala adapts its chapter format (Bab 01 to 04) into a structured cybersecurity workbook.",
    sprite: "/sprites/primbon-book.jpg",
    tone: "brass",
  },
  {
    tag: "ARTIFACT | INCENSE BRAZIER",
    title: "PEDUPAAN KEMENYAN",
    inApp: "In App: Live Curse Status Indicator",
    body: "An antique footed brass bowl used to burn fragrant kemenyan resin during Javanese ceremonies. In Sengkala, it tracks your cleansing ledger and shifts from active crimson alert to serene jade emerald when patched.",
    sprite: "/sprites/pedupaan-kemenyan.jpg",
    tone: "brass",
  },
  {
    tag: "ETYMOLOGY | CANDRA SENGKALA",
    title: "SENGKALA",
    body: "Best known in classical Javanese literature as Candra Sengkala (symbolic word chronograms encoding dates), and in everyday Javanese speech as misfortune or calamity that must be warded off. Used here as the name for inherited security flaws in legacy code.",
    tone: "plain",
  },
  {
    tag: "DIAGRAM | PROTECTIVE INSCRIPTION",
    title: "RAJAH (TAINT GRAPH)",
    body: "A traditional geometric chart or protective inscription drawn to map spiritual forces. In Sengkala, the Rajah is generated live from Babel AST traversal, tracing exact data paths from untrusted Source to dangerous Sink.",
    tone: "plain",
  },
  {
    tag: "VISUAL MOTIFS | WAYANG & BATIK",
    title: "GUNUNGAN & BATIK KAWUNG",
    body: "Gunungan (Kayon) opens and closes every scene in Javanese Wayang Kulit shadow theatre. Batik Kawung is one of Java's oldest royal geometric motifs (four-petal palm symmetry), framing Sengkala's pixel-sharp UI dividers.",
    tone: "plain",
  },
];

export type EngineTone = "plain" | "crimson" | "jade";

export interface EngineStep {
  title: string;
  body: string;
  tone: EngineTone;
}

export const ENGINE_STEPS: readonly EngineStep[] = [
  {
    title: "01. CLIENT AST SCANNER",
    body: "@babel/parser + @babel/traverse parse JS/TS purely statically in your browser (<50ms) and draw the interactive Rajah taint graph.",
    tone: "plain",
  },
  {
    title: "02. SOCRATIC AI MENTOR",
    body: "3-step progressive hint ladder explains how the exploit travels from source to sink without spoiling the patch, backed by offline fallbacks.",
    tone: "plain",
  },
  {
    title: "03. DUAL-GATE SANDBOX",
    body: "Isolated iframe (allow-scripts, no same-origin, 1500ms guard) tests Gate 1 Functional (anti-cheat) + Gate 2 Live Exploit payloads.",
    tone: "crimson",
  },
  {
    title: "04. JADE POSTMORTEM DIFF",
    // The mock says "signed"; the harness builds a SHA-256 hash receipt, not a signature.
    body: "Passing both gates turns the Rajah graph Sirih Jade and generates a SHA-256 verification receipt plus before/after patch diff.",
    tone: "jade",
  },
];

export const HERO = {
  kicker: "KIROWEEN 2026 COSTUME CONTEST | JAVANESE DARK FOLKLORE SECURITY SANDBOX",
  headline: ["LEGACY CODE CARRIES OLD CURSES.", "LEARN TO EXORCISE THEM BY HAND."],
  body: "Sengkala pairs authentic Javanese folklore with hands-on cybersecurity patching. Instead of reading passive linter warnings, you trace real source-to-sink taint graphs (Rajah), write security patches in Monaco Editor, and verify them live inside an isolated browser sandbox (Ruwatan) with zero server execution risk.",
  footnote:
    "1-click playable in browser | 4 curated CWE missions + GitHub Summon Mode | Built with Kiro Specs, Steering & Hooks",
  culturalLabel: "CULTURAL NOTE | WHY JAVANESE FOLKLORE?",
  culturalBody:
    "Traditionally, a Primbon is a Javanese almanac of calculation and omen, not a book of curses. Sengkala honors Javanese oral tradition by mapping each spirit's real folklore traits to a concrete OWASP / CWE vulnerability class.",
} as const;

export const SECTIONS = {
  bestiary: "PART I: THE JAVANESE BESTIARY (HOW FOLKLORE SPIRITS MAP TO REAL CWE EXPLOITS)",
  lexicon: "PART II: JAVANESE LEXICON & RITUAL ATTRIBUTES (CULTURAL ROOTS BEHIND EVERY TERM)",
  engine: "PART III: HOW THE EXORCISM ENGINE WORKS (ZERO SERVER RCE, 100% VERIFIABLE)",
} as const;

export const CLOSING = {
  title: "READY TO LIFT YOUR FIRST SENGKALA?",
  sub: "Start immediately with Bab 01 (Tuyul) in Kitab Primbon, or scan any public GitHub repository in Summon Mode.",
} as const;
