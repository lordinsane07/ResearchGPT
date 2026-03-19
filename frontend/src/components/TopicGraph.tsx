/**
 * ResearchGPT — Topic Graph Visualization
 * SVG-based node-link graph showing topic relationships from memory.
 */

import { useState, useMemo, useRef, useEffect, useCallback } from 'react';

interface GraphNode {
  id: string;
  label: string;
  x: number;
  y: number;
  radius: number;
}

interface GraphEdge {
  source: string;
  target: string;
}

interface TopicGraphProps {
  nodes: { id?: string; label?: string; topic?: string }[];
  edges: { source: string; target: string }[];
  onNodeClick?: (nodeId: string) => void;
}

export default function TopicGraph({ nodes: rawNodes, edges: rawEdges, onNodeClick }: TopicGraphProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [hoveredNode, setHoveredNode] = useState<string | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0 });

  const WIDTH = 400;
  const HEIGHT = 300;

  // Layout nodes in a force-directed-like circle
  const { nodes, edges } = useMemo(() => {
    if (!rawNodes.length) return { nodes: [] as GraphNode[], edges: [] as GraphEdge[] };

    const n = rawNodes.length;
    const centerX = WIDTH / 2;
    const centerY = HEIGHT / 2;
    const baseRadius = Math.min(WIDTH, HEIGHT) * 0.35;

    const layoutNodes: GraphNode[] = rawNodes.map((node, i) => {
      const angle = (2 * Math.PI * i) / n - Math.PI / 2;
      const label = node.label || node.topic || node.id || `Topic ${i + 1}`;
      // Vary radius slightly for visual interest
      const jitter = (i % 3) * 8 - 8;
      return {
        id: node.id || label,
        label,
        x: centerX + (baseRadius + jitter) * Math.cos(angle),
        y: centerY + (baseRadius + jitter) * Math.sin(angle),
        radius: Math.max(16, Math.min(28, 20 + label.length * 0.5)),
      };
    });

    const layoutEdges: GraphEdge[] = rawEdges.filter(
      (e) =>
        layoutNodes.some((n) => n.id === e.source) &&
        layoutNodes.some((n) => n.id === e.target),
    );

    return { nodes: layoutNodes, edges: layoutEdges };
  }, [rawNodes, rawEdges]);

  // Pan handlers
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if ((e.target as Element).closest('.graph-node')) return;
    setIsDragging(true);
    dragStart.current = { x: e.clientX - offset.x, y: e.clientY - offset.y };
  }, [offset]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!isDragging) return;
    setOffset({
      x: e.clientX - dragStart.current.x,
      y: e.clientY - dragStart.current.y,
    });
  }, [isDragging]);

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  useEffect(() => {
    const handleGlobalUp = () => setIsDragging(false);
    window.addEventListener('mouseup', handleGlobalUp);
    return () => window.removeEventListener('mouseup', handleGlobalUp);
  }, []);

  if (!nodes.length) {
    return (
      <div className="flex items-center justify-center py-8">
        <p className="text-xs text-[var(--color-text-muted)]">
          Topic graph will grow as you research more topics.
        </p>
      </div>
    );
  }

  const getNode = (id: string) => nodes.find((n) => n.id === id);

  // Find connected nodes for highlighting
  const connectedNodes = hoveredNode
    ? new Set([
        hoveredNode,
        ...edges.filter((e) => e.source === hoveredNode || e.target === hoveredNode)
          .flatMap((e) => [e.source, e.target]),
      ])
    : null;

  return (
    <div className="rounded-xl overflow-hidden bg-[rgba(255,255,255,0.02)] border border-[var(--color-glass-border)]">
      <svg
        ref={svgRef}
        width="100%"
        height={HEIGHT}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="select-none"
        style={{ cursor: isDragging ? 'grabbing' : 'grab' }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
      >
        <g transform={`translate(${offset.x}, ${offset.y})`}>
          {/* Edges */}
          {edges.map((edge, i) => {
            const source = getNode(edge.source);
            const target = getNode(edge.target);
            if (!source || !target) return null;

            const isHighlighted = connectedNodes?.has(edge.source) && connectedNodes?.has(edge.target);

            return (
              <line
                key={`edge-${i}`}
                x1={source.x}
                y1={source.y}
                x2={target.x}
                y2={target.y}
                stroke={isHighlighted ? 'rgba(34, 211, 238, 0.4)' : 'rgba(255, 255, 255, 0.08)'}
                strokeWidth={isHighlighted ? 2 : 1}
                className="transition-all duration-200"
              />
            );
          })}

          {/* Nodes */}
          {nodes.map((node) => {
            const isHovered = hoveredNode === node.id;
            const isConnected = connectedNodes?.has(node.id);
            const dimmed = connectedNodes && !isConnected;

            return (
              <g
                key={node.id}
                className="graph-node cursor-pointer"
                onClick={() => onNodeClick?.(node.id)}
                onMouseEnter={() => setHoveredNode(node.id)}
                onMouseLeave={() => setHoveredNode(null)}
              >
                {/* Glow ring */}
                {isHovered && (
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={node.radius + 6}
                    fill="none"
                    stroke="rgba(34, 211, 238, 0.3)"
                    strokeWidth={2}
                    className="animate-pulse"
                  />
                )}

                {/* Node circle */}
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={node.radius}
                  fill={
                    isHovered
                      ? 'rgba(34, 211, 238, 0.2)'
                      : dimmed
                      ? 'rgba(255, 255, 255, 0.02)'
                      : 'rgba(34, 211, 238, 0.08)'
                  }
                  stroke={
                    isHovered
                      ? 'rgba(34, 211, 238, 0.6)'
                      : dimmed
                      ? 'rgba(255, 255, 255, 0.05)'
                      : 'rgba(34, 211, 238, 0.25)'
                  }
                  strokeWidth={1.5}
                  className="transition-all duration-200"
                />

                {/* Label */}
                <text
                  x={node.x}
                  y={node.y}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fontSize={9}
                  fontWeight={isHovered ? 600 : 400}
                  fill={
                    dimmed
                      ? 'rgba(255, 255, 255, 0.15)'
                      : isHovered
                      ? 'rgba(34, 211, 238, 1)'
                      : 'rgba(255, 255, 255, 0.6)'
                  }
                  className="pointer-events-none transition-all duration-200"
                >
                  {node.label.length > 12 ? node.label.slice(0, 11) + '…' : node.label}
                </text>
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
