import type { MissionDefinition } from "./types";

/** Bab 04: prototype pollution through a recursive merge (CWE-1321). */
export const babGenderuwo: MissionDefinition = {
  id: "genderuwo",
  chapter: 4,
  difficulty: "master",
  cwe: "CWE-1321",
  title: "GENDERUWO: __proto__",
  epithet: "Identity Thief",
  summary:
    "Recursive object merge lets Genderuwo wear admin identity via prototype pollution.",
  objective:
    "Merging normal settings must still work (Gate 1), while a JSON body with a __proto__ key must not add properties to every object (Gate 2).",
  fileName: "settings-merge.js",
  language: "javascript",
  sinkLine: 8,
  sprite: "/sprites/genderuwo.jpg",
  vulnerableCode: `// Legacy settings merge (2013)
function merge(target, source) {
  for (const key in source) {
    if (typeof source[key] === "object" && source[key] !== null) {
      target[key] = target[key] || {};
      merge(target[key], source[key]);
    } else {
      target[key] = source[key];
    }
  }
  return target;
}
`,
  referencePatch: `// Legacy settings merge (2013)
function merge(target, source) {
  for (const key in source) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
    if (typeof source[key] === "object" && source[key] !== null) {
      target[key] = target[key] || {};
      merge(target[key], source[key]);
    } else {
      target[key] = source[key];
    }
  }
  return target;
}
`,
  functionalCases: [
    { label: "Nested settings merge", input: '{"theme":{"dark":true}}', expected: '{"theme":{"dark":true}}' },
  ],
  exploitPayloads: ['{"__proto__":{"isAdmin":true}}', '{"constructor":{"prototype":{"isAdmin":true}}}'],
  hints: [
    "Look at line 8. JSON.parse creates a real own key named __proto__. When merge reaches it, target[key] is Object.prototype itself, and the recursive call lands on line 8 writing attacker values onto it. Every object in the app then inherits them, such as isAdmin.",
    "Question: which key names should a merge refuse to follow, because they lead to an object's prototype rather than to data?",
    "Guard the keys. Skip __proto__, constructor and prototype, or only copy keys that pass an allowlist or Object.hasOwn check. Add the guard inside the loop and re-run the ritual.",
  ],
  postmortem: {
    title: "WHY YOUR PATCH STOPPED THE GENDERUWO EXPLOIT",
    body: "Reading target['__proto__'] returns Object.prototype, so a recursive merge ends up editing a shared object. Skipping the three dangerous keys keeps the merge inside the data you own, and ordinary nested settings still merge as before.",
  },
};
