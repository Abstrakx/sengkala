import type { MissionDefinition } from "./types";

/** Bab 02: `eval()` remote code injection (CWE-95). */
export const babSantet: MissionDefinition = {
  id: "santet",
  chapter: 2,
  difficulty: "adept",
  cwe: "CWE-95",
  title: "SANTET: eval() Curse",
  epithet: "Remote Hexer",
  summary:
    "Legacy calculator passes raw user formula into eval(), opening remote code execution.",
  objective:
    "A plain number such as 20 must still return 20 (Gate 1), while any formula that tries to run code must be rejected without executing (Gate 2).",
  fileName: "discount-calc.js",
  language: "javascript",
  sinkLine: 4,
  sprite: "/sprites/santet.jpg",
  vulnerableCode: `// Legacy discount calculator (2012)
function applyDiscount(formula) {
  // formula arrives from the checkout form field
  const result = eval(formula);
  return Number(result);
}
`,
  referencePatch: `// Legacy discount calculator (2012)
function applyDiscount(formula) {
  // formula arrives from the checkout form field
  const result = JSON.parse(formula);
  return Number(result);
}
`,
  functionalCases: [
    { label: "Whole number discount", input: "20", expected: "20" },
    { label: "Decimal discount", input: "7.5", expected: "7.5" },
  ],
  exploitPayloads: ["window.pwned = true", "alert(document.cookie)"],
  hints: [
    "Look at line 4. The checkout field text arrives as formula and eval() treats it as JavaScript source. Anyone who types code instead of a number runs that code inside your page.",
    "Question: the function only needs to read a number. Which built-in turns a string into data without ever running it as code?",
    "Parse the string as data instead of executing it. JSON.parse (or a strict numeric parser) reads 20 or 7.5 and throws on anything that looks like code. Replace the eval() call and re-run the ritual.",
  ],
  postmortem: {
    title: "WHY YOUR PATCH STOPPED THE SANTET EXPLOIT",
    body: "eval() compiles its argument and runs it with the page's full privileges. A data parser only accepts data. Once the formula goes through JSON.parse, text like window.pwned = true is a syntax error and nothing runs, while real numbers keep working.",
  },
};
