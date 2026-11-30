// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Representasi internal (tidak diekspor dari API publik). AST Babel tidak pernah masuk ke state UI.

import type { NodePath } from "@babel/traverse";
import type { CurseKind, NodeStatus } from "./types";

/** Any Babel AST node, typed from the Babel 8 copy bundled with @babel/traverse. */
export type BabelNode = NodePath["node"];
export type NodeOf<T extends BabelNode["type"]> = Extract<BabelNode, { type: T }>;

export type DefUseRole = "binding" | "inline-source" | "loop" | "sink";

export interface DefUseNode {
  id: string;
  babelNode: BabelNode;
  lineNumber: number;
  label: string;
  role: DefUseRole;
  /** Value is a literal that never changes, so it carries no taint. */
  isLiteral: boolean;
  /** Value comes from attacker-controlled browser or request input (location, document.URL, req.query). */
  untrustedInput: boolean;
}

export interface DefUseEdge {
  fromId: string;
  toId: string;
}

/**
 * Dangerous sinks plus their safe counterparts. Safe sinks let rules report a
 * cleansed path, which separates a real fix from deleted code.
 */
export type SinkType =
  | "html"
  | "text"
  | "eval"
  | "safe-parse"
  | "sql"
  | "sql-param"
  | "merge-assign";

export interface SinkCall {
  nodeId: string;
  sinkType: SinkType;
  /** Def-use nodes whose values flow into the sink argument. */
  inputIds: string[];
  /** merge-assign only: the loop body guards dangerous keys. */
  guarded?: boolean;
}

export interface DefUseGraph {
  nodes: Map<string, DefUseNode>;
  edges: DefUseEdge[];
  sinkCalls: SinkCall[];
}

/** A rule match: a source -> sink path that is either still cursed or protected. */
export interface RuleHit {
  curse: CurseKind;
  cwe: string;
  status: NodeStatus;
  /** source -> ... -> sink, inclusive. */
  pathNodeIds: string[];
}

export type Rule = (graph: DefUseGraph) => RuleHit[];
