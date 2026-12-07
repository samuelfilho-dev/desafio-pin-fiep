import { sankey, sankeyLeft } from "d3-sankey";
import type { SupplyChainResponse } from "@/types/api";

export interface SupplyChainGraphNode {
  id: string;
  sectorId: string;
  name: string;
  level: -1 | 0 | 1;
  companyCount: number;
}

export interface SupplyChainGraphLink {
  source: string;
  target: string;
  intensity: number;
  value: number;
}

export interface SupplyChainGraphData {
  nodes: SupplyChainGraphNode[];
  links: SupplyChainGraphLink[];
}

export function createSupplyChainGraph(
  data: SupplyChainResponse,
): SupplyChainGraphData {
  const center = data.nodes.find((node) => node.level === 0);
  if (!center) {
    throw new Error("A resposta da cadeia produtiva não contém o setor central.");
  }

  const idFor = (level: -1 | 0 | 1, sectorId: string) =>
    `${level === -1 ? "up" : level === 1 ? "down" : "center"}:${sectorId}`;
  const nodes: SupplyChainGraphNode[] = data.nodes.map((node) => ({
    id: idFor(node.level, node.sectorId),
    sectorId: node.sectorId,
    name: node.name,
    level: node.level,
    companyCount: node.companyCount,
  }));
  const nodeBySectorAndLevel = new Map(
    data.nodes.map((node) => [`${node.level}:${node.sectorId}`, node]),
  );
  const links: SupplyChainGraphLink[] = data.edges.map((edge) => {
    const upstream = nodeBySectorAndLevel.get(`-1:${edge.source}`);
    const downstream = nodeBySectorAndLevel.get(`1:${edge.target}`);
    const sourceIsCenter = edge.source === center.sectorId;

    if (upstream && edge.target === center.sectorId) {
      return {
        source: idFor(-1, upstream.sectorId),
        target: idFor(0, center.sectorId),
        intensity: edge.intensity,
        value: edge.intensity,
      };
    }

    if (sourceIsCenter && downstream) {
      return {
        source: idFor(0, center.sectorId),
        target: idFor(1, downstream.sectorId),
        intensity: edge.intensity,
        value: edge.intensity,
      };
    }

    throw new Error(
      `A relação ${edge.source} → ${edge.target} não corresponde aos setores da resposta.`,
    );
  });

  return { nodes, links };
}

export function layoutSupplyChainGraph(
  graph: SupplyChainGraphData,
  extent: [[number, number], [number, number]],
) {
  if (graph.links.length === 0) return null;

  const nodeWidth = 18;
  const layout = sankey<SupplyChainGraphNode, Pick<SupplyChainGraphLink, "intensity">>()
    .nodeId((node) => node.id)
    .nodeAlign(sankeyLeft)
    .nodeWidth(nodeWidth)
    .nodePadding(22)
    .nodeSort(null)
    .extent(extent)({
      nodes: graph.nodes.map((node) => ({ ...node })),
      links: graph.links.map((link) => ({ ...link })),
    });

  // D3 uses the connected layers for vertical spacing. Keep the three role
  // columns fixed on screen even when the graph only has two layers.
  const [[left], [right]] = extent;
  const columnSpacing = (right - left - nodeWidth) / 2;
  for (const node of layout.nodes) {
    node.x0 = left + (node.level + 1) * columnSpacing;
    node.x1 = node.x0 + nodeWidth;
  }

  return layout;
}
