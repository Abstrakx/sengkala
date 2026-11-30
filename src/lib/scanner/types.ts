// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Kontrak publik scanner (lihat .kiro/specs/ast-curse-scanner/design.md).
// Scanner hanya membaca AST, tidak pernah mengeksekusi kode learner (Zero Server RCE).

/** One curse per curated Kitab Primbon spirit. */
export type CurseKind = "tuyul" | "santet" | "banaspati" | "genderuwo";

export type NodeKind = "source" | "transform" | "sink";
export type NodeStatus = "cursed" | "cleansed";

export interface RajahNode {
  id: string;
  kind: NodeKind;
  status: NodeStatus;
  /** Short description, e.g. "location.hash". */
  label: string;
  /** 1-indexed, from Babel `node.loc.start.line`. */
  lineNumber: number;
  /** Set when this node participates in a curse path. */
  curse?: CurseKind;
  /** Set on sink nodes, e.g. "CWE-79". */
  cwe?: string;
}

export interface RajahEdge {
  id: string;
  /** RajahNode id. */
  source: string;
  /** RajahNode id. */
  target: string;
  status: NodeStatus;
}

export interface RajahGraphData {
  nodes: RajahNode[];
  edges: RajahEdge[];
}

export interface CurseFinding {
  curse: CurseKind;
  cwe: string;
  sourceNodeId: string;
  sinkNodeId: string;
  /** source -> ... -> sink, inclusive. */
  pathNodeIds: string[];
}

export interface ParseWarning {
  message: string;
  /** >= 1 */
  line: number;
  /** >= 0 */
  column: number;
}

export interface ScanResult {
  /** Empty on parse error or empty input. */
  graph: RajahGraphData;
  /** Cursed findings only. Empty on parse error or empty input. */
  findings: CurseFinding[];
  /** Non-null only on a syntax error or an unexpected internal error. */
  warning: ParseWarning | null;
}

export type ScanFn = (sourceCode: string) => ScanResult;
