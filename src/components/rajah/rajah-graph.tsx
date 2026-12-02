"use client";

import "@xyflow/react/dist/style.css";
import { createContext, useContext, useMemo } from "react";
import {
  Handle,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
  type NodeTypes,
} from "@xyflow/react";
import type { NodeStatus, RajahGraphData, RajahNodeData } from "@/missions/types";

// 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
// Visualisasi Rajah: merah (cursed) saat jalur source -> sink masih terbuka,
// hijau Sirih (cleansed) setelah ruwatan lolos. Klik node melompat ke baris kode.

const JumpContext = createContext<(line: number) => void>(() => undefined);

const EDGE_COLOR: Record<NodeStatus, string> = { cursed: "#C83E2B", cleansed: "#3B8C6E" };

function boxStyle(data: RajahNodeData): string {
  if (data.status === "cleansed") return "border-jade bg-jade-wash text-jade-light";
  return data.kind === "sink"
    ? "border-crimson bg-crimson-wash text-crimson-light"
    : "border-brass bg-ebony-raised text-brass-light";
}

function RajahNodeCard({ data }: NodeProps<Node<RajahNodeData>>) {
  const jump = useContext(JumpContext);
  const safeSink = data.status === "cleansed" && data.kind === "sink";
  const heading = safeSink ? "SAFE SINK" : data.label;

  return (
    <div className={`w-[300px] border-2 p-3 font-mono ${boxStyle(data)}`}>
      <Handle type="target" position={Position.Top} className="!h-2 !w-2 !border-0 !bg-sandstone" />
      <button
        type="button"
        onClick={() => jump(data.lineNumber)}
        className="nodrag nopan block w-full text-left"
        aria-label={`Jump to line ${data.lineNumber}: ${heading}`}
      >
        <span className="block text-[10px] font-bold tracking-wide">
          [{heading}] LINE {data.lineNumber} | {safeSink ? "VERIFIED" : data.detail}
        </span>
        <code className="mt-2 block break-all text-[13px] text-parchment">{data.code}</code>
        {data.status === "cursed" && data.kind === "sink" ? (
          <span className="mt-2 block text-[10px] text-crimson-light">
            &gt; Click node to jump to line {data.lineNumber}
          </span>
        ) : null}
      </button>
      <Handle type="source" position={Position.Bottom} className="!h-2 !w-2 !border-0 !bg-sandstone" />
    </div>
  );
}

const nodeTypes: NodeTypes = { rajah: RajahNodeCard };

interface RajahGraphProps {
  graph: RajahGraphData;
  onJumpToLine: (line: number) => void;
}

/** Read-only taint graph. Layout comes from node positions in `graph`. */
export function RajahGraph({ graph, onJumpToLine }: RajahGraphProps) {
  const edges = useMemo<Edge[]>(
    () =>
      graph.edges.map((edge) => ({
        ...edge,
        style: { stroke: EDGE_COLOR[edge.data.status], strokeWidth: 2 },
      })),
    [graph.edges],
  );

  return (
    <JumpContext.Provider value={onJumpToLine}>
      <ReactFlow
        // fitView only runs on mount, so remount when the layout changes (node set or positions).
        key={graph.nodes.map((n) => `${n.id}@${n.position.x},${n.position.y}`).join("|")}
        nodes={graph.nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.15 }}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        zoomOnScroll={false}
        zoomOnPinch={false}
        zoomOnDoubleClick={false}
        panOnDrag={false}
        panOnScroll={false}
        proOptions={{ hideAttribution: true }}
        style={{ background: "transparent" }}
      />
    </JumpContext.Provider>
  );
}
