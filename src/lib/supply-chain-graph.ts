import type { SupplyChainResponse } from "@/types/api";

export interface SupplyChainGraphNode {
  id: string;
  sectorId: string;
  name: string;
  level: -1 | 0 | 1;
  companyCount: number;
  hidden?: boolean;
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
