import type { CurseKind, RajahGraphData as ScanGraph, RajahNode as ScanNode } from "@/lib/scanner";
import type { RajahGraphData as FlowGraph } from "@/missions/types";

// 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
// Adapter dari graf scanner (tanpa posisi) ke graf xyflow untuk panel Rajah. Scanner tidak tahu
// tata letak, jadi node disusun per lapisan: source di atas, sink di bawah, jalur paralel berdampingan.

const GAP_X = 340;
const GAP_Y = 150;

const SINK_DETAIL: Record<CurseKind, string> = {
  tuyul: "DOM XSS",
  santet: "CODE INJECTION",
  banaspati: "SQL INJECTION",
  genderuwo: "PROTOTYPE POLLUTION",
};

function detailFor(node: ScanNode, curse: CurseKind): string {
  if (node.kind === "source") return "UNTRUSTED INPUT";
  if (node.kind === "transform") return node.status === "cursed" ? "NO SANITIZATION" : "PROTECTED PATH";
  return SINK_DETAIL[curse];
}

/**
 * Layer of each node = longest edge path from a root. Relaxation is bounded by the node count,
 * so a cycle in the def-use graph cannot loop forever.
 */
function layerOf(graph: ScanGraph): Map<string, number> {
  const limit = graph.nodes.length;
  const layer = new Map(graph.nodes.map((n) => [n.id, 0]));
  for (let pass = 0; pass < limit; pass++) {
    let changed = false;
    for (const edge of graph.edges) {
      const next = (layer.get(edge.source) ?? 0) + 1;
      if (next < limit && next > (layer.get(edge.target) ?? 0)) {
        layer.set(edge.target, next);
        changed = true;
      }
    }
    if (!changed) break;
  }
  return layer;
}

/** Convert a scanner graph to xyflow nodes and edges. `fallback` names the spirit when a node carries none. */
export function toFlowGraph(graph: ScanGraph, fallback: CurseKind): FlowGraph {
  const layer = layerOf(graph);
  const perLayer = new Map<number, number>();
  for (const id of layer.values()) perLayer.set(id, (perLayer.get(id) ?? 0) + 1);
  const seen = new Map<number, number>();

  const nodes = graph.nodes.map((node) => {
    const depth = layer.get(node.id) ?? 0;
    const index = seen.get(depth) ?? 0;
    seen.set(depth, index + 1);
    const count = perLayer.get(depth) ?? 1;
    const spirit = node.curse ?? fallback;
    return {
      id: node.id,
      type: "rajah" as const,
      position: { x: index * GAP_X - ((count - 1) * GAP_X) / 2, y: depth * GAP_Y },
      data: {
        label: node.kind.toUpperCase(),
        detail: detailFor(node, spirit),
        code: node.label,
        lineNumber: node.lineNumber,
        kind: node.kind,
        status: node.status,
        spirit,
      },
    };
  });

  const edges = graph.edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    data: { status: edge.status },
  }));

  return { nodes, edges };
}
