import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/repositories/companies.repository", () => ({
  getCompanyByCnpj: vi.fn(),
  countCompaniesInSector: vi.fn(),
}));
vi.mock("@/server/repositories/supply-chain.repository", () => ({
  getAdjacentSectors: vi.fn(),
}));

import * as companies from "@/server/repositories/companies.repository";
import * as chain from "@/server/repositories/supply-chain.repository";
import { getSupplyChain } from "@/server/services/supply-chain.service";

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(companies.countCompaniesInSector).mockResolvedValue(4);
  vi.mocked(companies.getCompanyByCnpj).mockResolvedValue({
    cnpj: "99000001000195",
    legalName: "Empresa",
    state: "PR",
    sectorId: "S07",
    sectorName: "Componentes",
  });
  vi.mocked(chain.getAdjacentSectors).mockImplementation(async (_sectorId, direction) =>
    direction === "upstream"
      ? [{ sectorId: "S03", name: "Siderurgia", intensity: 0.62, companyCount: 3 }]
      : [{ sectorId: "S11", name: "Máquinas", intensity: 0.48, companyCount: 5 }],
  );
});

describe("supply-chain service", () => {
  it("monta nós -1, 0 e 1 e arestas nas direções corretas", async () => {
    const response = await getSupplyChain("99000001000195");
    expect(response?.nodes.map((node) => node.level)).toEqual([-1, 0, 1]);
    expect(response?.edges).toEqual([
      { source: "S03", target: "S07", intensity: 0.62 },
      { source: "S07", target: "S11", intensity: 0.48 },
    ]);
  });

  it("retorna null para empresa inexistente", async () => {
    vi.mocked(companies.getCompanyByCnpj).mockResolvedValue(null);
    expect(await getSupplyChain("99000001000999")).toBeNull();
  });
});
