import type { MissionDefinition } from "./types";

/** Bab 01: jQuery `.html()` DOM XSS (CWE-79). */
export const babTuyul: MissionDefinition = {
  id: "tuyul",
  chapter: 1,
  difficulty: "novice",
  cwe: "CWE-79",
  title: "TUYUL: jQuery XSS",
  epithet: "Cookie Thief",
  summary:
    "Unsanitized location.hash flows straight into $('#bio').html(), letting Tuyul steal session cookies.",
  objective:
    "Keep a normal bio visible inside #bio (Gate 1), while HTML such as <img onerror=...> must be neutralized completely and never execute (Gate 2).",
  fileName: "profile-widget.js",
  language: "javascript",
  sinkLine: 8,
  sprite: "/sprites/tuyul.jpg",
  vulnerableCode: `// Legacy Profile Widget (2014)
function renderUserBio() {
  const raw = window.location.hash.slice(1);
  if (!raw) return;
  const bio = decodeURIComponent(raw);

  // BUG: Injects untrusted hash as raw HTML
  $('#bio').html(bio);
}

$(document).ready(function () {
  renderUserBio();
});
`,
  referencePatch: `// Legacy Profile Widget (2014)
function renderUserBio() {
  const raw = window.location.hash.slice(1);
  if (!raw) return;
  const bio = decodeURIComponent(raw);

  // SAFE: writes textContent, tags are never parsed
  $('#bio').text(bio);
}

$(document).ready(function () {
  renderUserBio();
});
`,
  functionalCases: [
    { label: "Plain bio renders intact", input: "Halo Nusantara", expected: "Halo Nusantara" },
  ],
  exploitPayloads: [
    "<img src=x onerror=stealCookie()>",
    "<script>stealCookie()</script>",
  ],
  hints: [
    "Look at line 8. The value after # in the URL is attacker controlled. It travels through decodeURIComponent unchanged and reaches .html(), which parses it as markup. An <img onerror=...> tag then runs script in the visitor's session.",
    "Question: which jQuery method places a plain string into an element without parsing it as HTML, so a normal bio still shows up?",
    "Use the text-only setter, .text(). It writes the value as textContent, so tags stay inert characters. Apply it at the sink on line 8 and re-run the ritual.",
  ],
  postmortem: {
    title: "WHY YOUR PATCH STOPPED THE TUYUL EXPLOIT",
    body: "Replacing .html(bio) with .text(bio) makes jQuery write to textContent instead of innerHTML. A malicious <img onerror=...> payload is displayed as literal text and the browser never builds an element from it, so no handler can fire and no cookie leaves the page.",
  },
};
