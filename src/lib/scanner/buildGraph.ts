import type { DefUseGraph, RuleHit } from "./internal";
import type { CurseFinding, NodeKind, RajahEdge, RajahGraphData, RajahNode } from "./types";

// 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
// Gabungkan hasil rule menjadi RajahGraphData. Hanya node/edge pada jalur temuan yang dikeluarkan,
// sehingga kode yang dihapus menghasilkan graf kosong (beda dengan kode yang benar-benar diperbaiki).

function kindAt(index: number, length: number): NodeKind {
  if (index === 0) return "source";
  return index === length - 1 ? "sink" : "transform";
}

/** Build the xyflow-ready graph (minus layout) and the cursed findings. Pure. */
export function buildGraph(
  defUse: DefUseGraph,
  hits: RuleHit[],
): { graph: RajahGraphData; findings: CurseFinding[] } {
  const nodes = new Map<string, RajahNode>();
  const edges = new Map<string, RajahEdge>();
  const findings: CurseFinding[] = [];

  for (const hit of hits) {
    const path = hit.pathNodeIds;
    if (path.length < 2) continue;

    path.forEach((id, index) => {
      const source = defUse.nodes.get(id);
      if (!source) return;
      const kind = kindAt(index, path.length);
      const existing = nodes.get(id);
      if (existing) {
        if (hit.status === "cursed") existing.status = "cursed";
        return;
      }
      nodes.set(id, {
        id,
        kind,
        status: hit.status,
        label: source.label,
        lineNumber: source.lineNumber,
        curse: hit.curse,
        ...(kind === "sink" ? { cwe: hit.cwe } : {}),
      });
    });

    for (let i = 0; i < path.length - 1; i++) {
      const id = `${path[i]}->${path[i + 1]}`;
      const existing = edges.get(id);
      if (existing) {
        if (hit.status === "cursed") existing.status = "cursed";
        continue;
      }
      edges.set(id, { id, source: path[i], target: path[i + 1], status: hit.status });
    }

    if (hit.status === "cursed") {
      findings.push({
        curse: hit.curse,
        cwe: hit.cwe,
        sourceNodeId: path[0],
        sinkNodeId: path[path.length - 1],
        pathNodeIds: [...path],
      });
    }
  }

  return { graph: { nodes: [...nodes.values()], edges: [...edges.values()] }, findings };
}
