import type { NodeKind, NodeStatus, RajahGraphData, SpiritId } from "./types";

// 🟢 [PLUMBING / TS HELPERS / TESTS]
// TODO(scanner): sementara. Fase scanner akan menggantikan fixture ini dengan hasil
// Babel AST (`scanSource`). Bentuk keluarannya sengaja sama dengan RajahGraphData.

interface Step {
  kind: NodeKind;
  line: number;
  detail: string;
  cursed: string;
  cleansed: string;
}

const STEPS: Record<SpiritId, Step[]> = {
  tuyul: [
    { kind: "source", line: 3, detail: "UNTRUSTED INPUT", cursed: "const raw = window.location.hash;", cleansed: "const raw = window.location.hash;" },
    { kind: "transform", line: 5, detail: "NO SANITIZATION", cursed: "const bio = decodeURIComponent(raw);", cleansed: "const bio = decodeURIComponent(raw);" },
    { kind: "sink", line: 8, detail: "DOM XSS", cursed: "$('#bio').html(bio);", cleansed: "$('#bio').text(bio);" },
  ],
  santet: [
    { kind: "source", line: 2, detail: "UNTRUSTED INPUT", cursed: "function applyDiscount(formula)", cleansed: "function applyDiscount(formula)" },
    { kind: "sink", line: 4, detail: "CODE INJECTION", cursed: "const result = eval(formula);", cleansed: "const result = JSON.parse(formula);" },
  ],
  banaspati: [
    { kind: "source", line: 2, detail: "UNTRUSTED INPUT", cursed: "function buildLoginQuery(username, password)", cleansed: "function buildLoginQuery(username, password)" },
    { kind: "transform", line: 3, detail: "STRING CONCAT", cursed: "\"... name = '\" + username + \"'\"", cleansed: "\"... name = ? AND pass = ?\"" },
    { kind: "sink", line: 5, detail: "SQL INJECTION", cursed: "return { sql: sql, params: [] };", cleansed: "return { sql: sql, params: [username, password] };" },
  ],
  genderuwo: [
    { kind: "source", line: 2, detail: "UNTRUSTED INPUT", cursed: "function merge(target, source)", cleansed: "function merge(target, source)" },
    { kind: "transform", line: 3, detail: "NO KEY GUARD", cursed: "for (const key in source) {", cleansed: "if (key === \"__proto__\") continue;" },
    { kind: "sink", line: 6, detail: "PROTOTYPE POLLUTION", cursed: "merge(target[key], source[key]);", cleansed: "merge(target[key], source[key]);" },
  ],
};

const LABEL: Record<NodeKind, string> = {
  source: "SOURCE",
  transform: "TRANSFORM",
  sink: "SINK",
};

/** Fixture Rajah graph for a mission, in a vulnerable or a cleansed state. */
export function previewGraph(spirit: SpiritId, status: NodeStatus): RajahGraphData {
  const steps = STEPS[spirit];
  const nodes = steps.map((s, i) => ({
    id: `${spirit}-${i}`,
    type: "rajah" as const,
    position: { x: 0, y: i * 150 },
    data: {
      label: LABEL[s.kind],
      detail: s.detail,
      code: status === "cursed" ? s.cursed : s.cleansed,
      lineNumber: s.line,
      kind: s.kind,
      status,
      spirit,
    },
  }));
  const edges = nodes.slice(1).map((n, i) => ({
    id: `${spirit}-e${i}`,
    source: nodes[i].id,
    target: n.id,
    data: { status },
  }));
  return { nodes, edges };
}
