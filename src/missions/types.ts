// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Kontrak tipe untuk misi dan view-model UI. Tipe scanner ada di src/lib/scanner/types.ts.

import type { CurseKind } from "@/lib/scanner/types";

/** Spirit identifiers, one per curated Kitab Primbon curse (same as scanner `CurseKind`). */
export type SpiritId = CurseKind;

export type Difficulty = "novice" | "adept" | "master";
export type NodeKind = "source" | "transform" | "sink";
export type NodeStatus = "cursed" | "cleansed";

/** Data carried by every Rajah graph node (xyflow `data` payload). */
export interface RajahNodeData extends Record<string, unknown> {
  label: string;
  detail: string;
  code: string;
  lineNumber: number;
  kind: NodeKind;
  status: NodeStatus;
  spirit: SpiritId;
}

export interface RajahNode {
  id: string;
  type: "rajah";
  position: { x: number; y: number };
  data: RajahNodeData;
}

export interface RajahEdge {
  id: string;
  source: string;
  target: string;
  data: { status: NodeStatus };
}

export interface RajahGraphData {
  nodes: RajahNode[];
  edges: RajahEdge[];
}

export interface Finding {
  spirit: SpiritId;
  cwe: string;
  sourceLine: number;
  sinkLine: number;
  path: number[];
}

export interface ScanResult {
  findings: Finding[];
  graph: RajahGraphData;
  parseWarning?: string;
}

export interface FunctionalCase {
  label: string;
  input: string;
  expected: string;
}

export interface MissionDefinition {
  id: SpiritId;
  chapter: number;
  difficulty: Difficulty;
  cwe: string;
  /** Card title, e.g. "TUYUL: jQuery XSS". */
  title: string;
  /** Short role of the spirit, e.g. "Cookie Thief". */
  epithet: string;
  summary: string;
  objective: string;
  fileName: string;
  language: "javascript";
  vulnerableCode: string;
  referencePatch: string;
  /** Line (1-based) of the dangerous sink in `vulnerableCode`. */
  sinkLine: number;
  functionalCases: FunctionalCase[];
  exploitPayloads: string[];
  /** Socratic ladder: [how it flows, which API + guiding question, safe pattern name]. */
  hints: [string, string, string];
  postmortem: { title: string; body: string };
  sprite: string;
}

export interface RuwatanCheck {
  label: string;
  passed: boolean;
  ms: number;
}

export interface RuwatanResult {
  gate1: { passed: boolean; details: string };
  gate2: { passed: boolean; details: string };
  astClean: boolean;
  passed: boolean;
  checks: RuwatanCheck[];
}
