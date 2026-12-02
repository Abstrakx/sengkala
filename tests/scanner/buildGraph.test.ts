import { describe, expect, it } from "vitest";
import { buildGraph } from "@/lib/scanner/buildGraph";
import type { BabelNode, DefUseGraph, DefUseNode, RuleHit } from "@/lib/scanner/internal";

// 🟢 [PLUMBING / TS HELPERS / TESTS] buildGraph: Requirements 6.1, 8.2, 8.3.

// babelNode tidak dipakai buildGraph, jadi placeholder cukup untuk graf buatan tangan.
function node(id: string, lineNumber: number, role: DefUseNode["role"]): DefUseNode {
  return {
    id,
    babelNode: {} as BabelNode,
    lineNumber,
    label: `label-${id}`,
    role,
    isLiteral: false,
    untrustedInput: role === "inline-source",
  };
}

function handBuilt(): DefUseGraph {
  const nodes = new Map<string, DefUseNode>([
    ["a", node("a", 1, "inline-source")],
    ["b", node("b", 2, "binding")],
    ["c", node("c", 3, "sink")],
  ]);
  return { nodes, edges: [], sinkCalls: [] };
}

const hit = (status: RuleHit["status"]): RuleHit => ({
  curse: "tuyul",
  cwe: "CWE-79",
  status,
  pathNodeIds: ["a", "b", "c"],
});

describe("buildGraph", () => {
  it("returns an empty, well-formed graph for an empty DefUseGraph", () => {
    const empty: DefUseGraph = { nodes: new Map(), edges: [], sinkCalls: [] };
    const { graph, findings } = buildGraph(empty, []);
    expect(graph).toEqual({ nodes: [], edges: [] });
    expect(findings).toEqual([]);
  });

  it("marks a cursed path: nodes/edges cursed, one finding, kinds source/transform/sink", () => {
    const { graph, findings } = buildGraph(handBuilt(), [hit("cursed")]);
    expect(graph.nodes.map((n) => [n.id, n.kind, n.status])).toEqual([
      ["a", "source", "cursed"],
      ["b", "transform", "cursed"],
      ["c", "sink", "cursed"],
    ]);
    expect(graph.nodes.find((n) => n.id === "c")?.cwe).toBe("CWE-79");
    expect(graph.nodes.find((n) => n.id === "a")?.cwe).toBeUndefined();
    expect(graph.edges.map((e) => [e.source, e.target, e.status])).toEqual([
      ["a", "b", "cursed"],
      ["b", "c", "cursed"],
    ]);
    expect(findings).toEqual([
      {
        curse: "tuyul",
        cwe: "CWE-79",
        sourceNodeId: "a",
        sinkNodeId: "c",
        pathNodeIds: ["a", "b", "c"],
      },
    ]);
  });

  it("marks a cleansed path as cleansed and emits no findings", () => {
    const { graph, findings } = buildGraph(handBuilt(), [hit("cleansed")]);
    expect(graph.nodes).toHaveLength(3);
    expect(graph.nodes.every((n) => n.status === "cleansed")).toBe(true);
    expect(graph.edges.every((e) => e.status === "cleansed")).toBe(true);
    expect(findings).toEqual([]);
  });

  it("lets cursed override cleansed on shared nodes regardless of hit order", () => {
    const { graph, findings } = buildGraph(handBuilt(), [hit("cleansed"), hit("cursed")]);
    expect(graph.nodes.every((n) => n.status === "cursed")).toBe(true);
    expect(graph.edges.every((e) => e.status === "cursed")).toBe(true);
    expect(findings).toHaveLength(1);
  });
});
