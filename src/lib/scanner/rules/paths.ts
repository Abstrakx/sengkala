import { findPathBack } from "../trace";
import type { DefUseGraph, DefUseNode, RuleHit, SinkType } from "../internal";
import type { CurseKind, NodeStatus } from "../types";

// 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
// Helper bersama rule: telusuri mundur dari input sink ke source yang cocok, lalu tambahkan sink.

export type SourcePredicate = (node: DefUseNode, incoming: string[]) => boolean;

/** Attacker-controlled browser or request input. */
export const isUntrusted: SourcePredicate = (node) => node.untrustedInput;

/** Any value that is not a fixed literal: untrusted input, a parameter, or a computed value with no inputs. */
export const isDynamicRoot: SourcePredicate = (node, incoming) =>
  node.untrustedInput || (incoming.length === 0 && !node.isLiteral);

/** The start of a data flow, whatever its value. */
export const isRoot: SourcePredicate = (_node, incoming) => incoming.length === 0;

export function hitsFor(
  graph: DefUseGraph,
  curse: CurseKind,
  cwe: string,
  sinkType: SinkType,
  status: NodeStatus | ((guarded: boolean | undefined) => NodeStatus),
  isSource: SourcePredicate,
): RuleHit[] {
  const hits: RuleHit[] = [];
  for (const sink of graph.sinkCalls) {
    if (sink.sinkType !== sinkType) continue;
    const path = findPathBack(graph, sink.inputIds, isSource);
    if (!path) continue;
    hits.push({
      curse,
      cwe,
      status: typeof status === "function" ? status(sink.guarded) : status,
      pathNodeIds: [...path, sink.nodeId],
    });
  }
  return hits;
}
