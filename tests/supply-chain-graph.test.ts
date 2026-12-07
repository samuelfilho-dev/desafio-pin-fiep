import { assert, describe, expect, it } from "vitest";
import { createSupplyChainGraph, layoutSupplyChainGraph } from "@/lib/supply-chain-graph";
import type { SupplyChainResponse } from "@/types/api";

const company = {
  cnpj: "99.000.007/0001-71",
  legalName: "Empresa Fictícia 007 Ltda.",
  sectorId: "S05",
};
const center = { sectorId: "S05", name: "Papel e celulose", level: 0, companyCount: 11 } as const;
const buyers: SupplyChainResponse["nodes"] = [
  { sectorId: "S10", name: "Veículos automotores", level: 1, companyCount: 22 },
  { sectorId: "S18", name: "Embalagens", level: 1, companyCount: 21 },
  { sectorId: "S09", name: "Autopeças", level: 1, companyCount: 24 },
];
const buyerEdges = [
  { source: "S05", target: "S10", intensity: 0.82 },
  { source: "S05", target: "S18", intensity: 0.55 },
  { source: "S05", target: "S09", intensity: 0.49 },
];
const supplier = { sectorId: "S01", name: "Fornecedor", level: -1, companyCount: 5 } as const;
const supplierEdge = { source: "S01", target: "S05", intensity: 0.7 };
const extent: [[number, number], [number, number]] = [[205, 78], [795, 414]];

describe("layout da cadeia produtiva", () => {
  it.each([
    { label: "apenas compradores (empresa 007)", nodes: [center, ...buyers], edges: buyerEdges },
    { label: "apenas fornecedores", nodes: [supplier, center], edges: [supplierEdge] },
    { label: "fornecedores e compradores", nodes: [supplier, center, ...buyers], edges: [supplierEdge, ...buyerEdges] },
  ])("mantém as colunas fixas com $label", ({ nodes, edges }) => {
    const graph = createSupplyChainGraph({ company, nodes, edges });
    const layout = layoutSupplyChainGraph(graph, extent);
    assert(layout);

    const columnCenters = { "-1": 214, "0": 500, "1": 786 };
    expect(layout.nodes.map((node) => ({ x0: node.x0, x1: node.x1 }))).toEqual(
      nodes.map(({ level }) => ({ x0: columnCenters[level] - 9, x1: columnCenters[level] + 9 })),
    );
    expect(layout.links).toHaveLength(edges.length);
    for (const link of layout.links) {
      assert(typeof link.source === "object" && typeof link.target === "object");
      assert(link.source.x1 !== undefined && link.target.x0 !== undefined);
      expect(link.source.x1).toBeLessThan(link.target.x0);
      expect(link.width).toBeGreaterThan(0);
    }
  });

  it("preserva o estado vazio para um setor sem relações", () => {
    const graph = createSupplyChainGraph({ company, nodes: [center], edges: [] });

    expect(layoutSupplyChainGraph(graph, extent)).toBeNull();
  });
});
