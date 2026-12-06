"use client";

import {
  sankey,
  sankeyLinkHorizontal,
  type SankeyLink,
  type SankeyNode,
} from "d3-sankey";
import { useMemo, useState } from "react";
import { useId } from "react";
import { useElementWidth } from "@/hooks/useElementWidth";
import {
  createSupplyChainGraph,
  type SupplyChainGraphLink,
  type SupplyChainGraphNode,
} from "@/lib/supply-chain-graph";
import { formatPercent } from "@/lib/format";
import type { SupplyChainResponse } from "@/types/api";
import { ChartFigure } from "@/components/charts/ChartFigure";

type LayoutNode = SupplyChainGraphNode & SankeyNode<SupplyChainGraphNode, SupplyChainGraphLink>;
type LayoutLink = SupplyChainGraphLink & SankeyLink<SupplyChainGraphNode, SupplyChainGraphLink>;

const roleLabel = {
  "-1": "Fornecedor · fornece",
  "0": "Setor da empresa",
  "1": "Comprador · compra",
} as const;

function nodeId(node: SupplyChainGraphNode): string {
  return `${node.level}:${node.sectorId}`;
}

function endpointId(endpoint: string | SupplyChainGraphNode): string {
  return typeof endpoint === "string" ? endpoint : endpoint.id;
}

export function SupplyChainGraph({
  data,
  selectedNodeId,
  onSelectNode,
}: {
  data: SupplyChainResponse;
  selectedNodeId: string | null;
  onSelectNode: (id: string | null) => void;
}) {
  const { ref, width } = useElementWidth<HTMLDivElement>();
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const id = useId();
  const graph = useMemo(() => createSupplyChainGraph(data), [data]);
  const graphWidth = Math.max(1000, width);
  const visibleColumnCounts = [-1, 0, 1].map(
    (level) => graph.nodes.filter((node) => node.level === level).length,
  );
  const height = Math.max(460, Math.max(...visibleColumnCounts) * 62 + 150);
  const layout = useMemo(() => {
    if (graph.links.length === 0) return null;

    const nodes: SupplyChainGraphNode[] = graph.nodes.map((node) => ({ ...node }));
    for (const level of [-1, 0, 1] as const) {
      if (!nodes.some((node) => node.level === level)) {
        nodes.push({
          id: `placeholder:${level}`,
          sectorId: "",
          name: "",
          level,
          companyCount: 0,
          hidden: true,
        });
      }
    }
    const links = graph.links.map((link) => ({ ...link }));
    const sankeyLayout = sankey<SupplyChainGraphNode, SupplyChainGraphLink>()
      .nodeId((node) => node.id)
      .nodeAlign((node) => node.level + 1)
      .nodeWidth(18)
      .nodePadding(22)
      .nodeSort(null)
      .extent([
        [205, 78],
        [graphWidth - 205, height - 46],
      ]);

    return sankeyLayout({ nodes, links }) as {
      nodes: LayoutNode[];
      links: LayoutLink[];
    };
  }, [graph, graphWidth, height]);

  const linkPath = sankeyLinkHorizontal<SupplyChainGraphNode, SupplyChainGraphLink>();
  const focusedId = hoveredId ?? selectedNodeId;
  const activeConnected = useMemo(() => {
    if (!focusedId || !layout) return new Set<string>();
    const graphFocusedId =
      graph.nodes.find((node) => nodeId(node) === focusedId)?.id ?? focusedId;
    const connected = new Set([graphFocusedId]);
    for (const link of layout.links) {
      const source = endpointId(link.source);
      const target = endpointId(link.target);
      if (source === graphFocusedId) connected.add(target);
      if (target === graphFocusedId) connected.add(source);
    }
    return connected;
  }, [focusedId, graph.nodes, layout]);

  const tableRows = graph.links.map((link) => {
    const source = graph.nodes.find((node) => node.id === link.source);
    const target = graph.nodes.find((node) => node.id === link.target);
    return [
      source?.name ?? link.source,
      target?.name ?? link.target,
      formatPercent(link.intensity * 100),
    ];
  });
  const description = `${data.company.legalName}: ${visibleColumnCounts[0]} setores fornecedores e ${visibleColumnCounts[2]} setores compradores.`;
  const central = graph.nodes.find((node) => node.level === 0);

  return (
    <div ref={ref} className="min-w-0">
      {width > 0 && central && (
        <ChartFigure
          title="Mapa da cadeia produtiva"
          description={description}
          tableCaption="Relações da cadeia produtiva e intensidade"
          headers={["Origem", "Destino", "Intensidade"]}
          rows={tableRows.length > 0 ? tableRows : [[central.name, "Sem relação cadastrada", "—"]]}
          csvName={`cadeia_produtiva_${Date.now()}.csv`}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
            <p>Largura da ligação = intensidade da relação (0 a 1), não volume.</p>
            <div className="flex flex-wrap gap-3" aria-label="Legenda de posições">
              <span><i className="mr-1 inline-block size-2.5 rounded-sm bg-[#166534]" />Fornecedores</span>
              <span><i className="mr-1 inline-block size-2.5 rounded-sm bg-[#1f2937]" />Setor da empresa</span>
              <span><i className="mr-1 inline-block size-2.5 rounded-sm bg-[#0369a1]" />Compradores</span>
            </div>
          </div>
          <div className="overflow-x-auto rounded-lg bg-[#fbfcfb]">
            <svg
              width={graphWidth}
              height={height}
              role="group"
              aria-labelledby={`${id}-graph-title`}
              aria-describedby={`${id}-graph-description`}
            >
              <title id={`${id}-graph-title`}>Diagrama Sankey da cadeia produtiva</title>
              <desc id={`${id}-graph-description`}>{description} Selecione um setor para ver detalhes.</desc>
              <text x="205" y="34" textAnchor="middle" fill="#334155" fontSize="12" fontWeight="700">
                FORNECEDORES (MONTANTE)
              </text>
              <text x={graphWidth / 2} y="34" textAnchor="middle" fill="#334155" fontSize="12" fontWeight="700">
                SETOR DA EMPRESA
              </text>
              <text x={graphWidth - 205} y="34" textAnchor="middle" fill="#334155" fontSize="12" fontWeight="700">
                COMPRADORES (JUSANTE)
              </text>

              {layout ? (
                <g>
                  {layout.links.map((link, index) => {
                    const sourceId = endpointId(link.source);
                    const targetId = endpointId(link.target);
                    const graphFocusedId =
                      graph.nodes.find((node) => nodeId(node) === focusedId)?.id;
                    const active =
                      !graphFocusedId ||
                      sourceId === graphFocusedId ||
                      targetId === graphFocusedId;
                    return (
                      <path
                        key={`${sourceId}-${targetId}-${index}`}
                        d={linkPath(link) ?? ""}
                        fill="none"
                        stroke={sourceId.startsWith("up:") ? "#166534" : "#0369a1"}
                        strokeOpacity={active ? 0.36 : 0.07}
                        strokeWidth={Math.max(1, link.width ?? link.intensity)}
                        className="transition-[stroke-opacity] duration-200"
                      />
                    );
                  })}
                  {layout.nodes.filter((node) => !node.hidden).map((node) => {
                    const sectorNode = graph.nodes.find((item) => item.id === node.id);
                    if (!sectorNode) return null;
                    const sectorId = nodeId(sectorNode);
                    const focused = focusedId === sectorId;
                    const connected = activeConnected.has(node.id);
                    const rectHeight = Math.max(14, (node.y1 ?? node.y0 ?? 0) - (node.y0 ?? 0));
                    const rectY = node.y0 ?? 0;
                    const rectX = node.x0 ?? 0;
                    const rectWidth = (node.x1 ?? rectX + 18) - rectX;
                    const fill = node.level === -1 ? "#166534" : node.level === 1 ? "#0369a1" : "#1f2937";
                    const intensity = graph.links.find(
                      (link) =>
                        (link.source === node.id || link.target === node.id) &&
                        node.level !== 0,
                    )?.intensity;
                    const label = `${node.name}, ${roleLabel[node.level]}, ${node.companyCount} empresas. ${node.level === 0 || intensity === undefined ? "Intensidade não se aplica." : `Intensidade ${formatPercent(intensity * 100)}.`} Selecione para abrir os detalhes.`;

                    return (
                      <g
                        key={node.id}
                        role="button"
                        tabIndex={0}
                        aria-label={label}
                        aria-pressed={selectedNodeId === sectorId}
                        onPointerEnter={() => setHoveredId(sectorId)}
                        onPointerLeave={() => setHoveredId(null)}
                        onFocus={() => setHoveredId(sectorId)}
                        onBlur={() => setHoveredId(null)}
                        onClick={() => onSelectNode(selectedNodeId === sectorId ? null : sectorId)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            onSelectNode(selectedNodeId === sectorId ? null : sectorId);
                          }
                        }}
                        className="cursor-pointer outline-none"
                        opacity={!focusedId || connected ? 1 : 0.38}
                      >
                        {focused && (
                          <rect
                            x={rectX - 4}
                            y={rectY - 4}
                            width={rectWidth + 8}
                            height={rectHeight + 8}
                            rx="7"
                            fill="none"
                            stroke="#0f766e"
                            strokeWidth="2"
                          />
                        )}
                        <rect
                          x={rectX}
                          y={rectY}
                          width={rectWidth}
                          height={rectHeight}
                          rx="4"
                          fill={fill}
                          stroke={focused ? "#0f766e" : "#ffffff"}
                          strokeWidth={focused ? "2" : "1"}
                        />
                        {node.level === -1 ? (
                          <>
                            <text x={rectX - 12} y={rectY + rectHeight / 2 - 3} textAnchor="end" fill="#17211c" fontSize="12" fontWeight="600">
                              {node.name}
                            </text>
                            <text x={rectX - 12} y={rectY + rectHeight / 2 + 13} textAnchor="end" fill="#64748b" fontSize="10">
                              fornece · {node.companyCount} empresas
                            </text>
                          </>
                        ) : node.level === 1 ? (
                          <>
                            <text x={rectX + rectWidth + 12} y={rectY + rectHeight / 2 - 3} fill="#17211c" fontSize="12" fontWeight="600">
                              {node.name}
                            </text>
                            <text x={rectX + rectWidth + 12} y={rectY + rectHeight / 2 + 13} fill="#64748b" fontSize="10">
                              compra · {node.companyCount} empresas
                            </text>
                          </>
                        ) : (
                          <>
                            <text x={rectX + rectWidth / 2} y={rectY - 10} textAnchor="middle" fill="#17211c" fontSize="12" fontWeight="700">
                              {node.name}
                            </text>
                            <text x={rectX + rectWidth / 2} y={rectY + rectHeight + 16} textAnchor="middle" fill="#64748b" fontSize="10">
                              {node.companyCount} empresas
                            </text>
                          </>
                        )}
                      </g>
                    );
                  })}
                </g>
              ) : (
                <g>
                  <g
                    role="button"
                    tabIndex={0}
                    aria-label={`${central.name}, setor da empresa, ${central.companyCount} empresas. Intensidade não se aplica. Selecione para abrir os detalhes.`}
                    aria-pressed={selectedNodeId === nodeId(central)}
                    onPointerEnter={() => setHoveredId(nodeId(central))}
                    onPointerLeave={() => setHoveredId(null)}
                    onFocus={() => setHoveredId(nodeId(central))}
                    onBlur={() => setHoveredId(null)}
                    onClick={() =>
                      onSelectNode(
                        selectedNodeId === nodeId(central) ? null : nodeId(central),
                      )
                    }
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        onSelectNode(
                          selectedNodeId === nodeId(central) ? null : nodeId(central),
                        );
                      }
                    }}
                    className="cursor-pointer outline-none"
                  >
                    <rect
                      x={graphWidth / 2 - 9}
                      y={height / 2 - 28}
                      width="18"
                      height="56"
                      rx="4"
                      fill="#1f2937"
                      stroke={focusedId === nodeId(central) ? "#0f766e" : "#ffffff"}
                      strokeWidth={focusedId === nodeId(central) ? "3" : "1"}
                    />
                    <text x={graphWidth / 2} y={height / 2 - 45} textAnchor="middle" fill="#17211c" fontSize="13" fontWeight="700">
                      {central.name}
                    </text>
                  </g>
                  <text x={graphWidth / 2} y={height / 2 + 55} textAnchor="middle" fill="#64748b" fontSize="12">
                    Sem relações cadastradas para este setor
                  </text>
                  <text x={graphWidth / 2} y={height / 2 + 75} textAnchor="middle" fill="#64748b" fontSize="11">
                    {central.companyCount} empresas na base
                  </text>
                </g>
              )}
            </svg>
          </div>
        </ChartFigure>
      )}
    </div>
  );
}
