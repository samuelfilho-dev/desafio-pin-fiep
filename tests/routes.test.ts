import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/services/overview.service", () => ({ getOverview: vi.fn() }));
vi.mock("@/server/repositories/overview.repository", () => ({ sectorExists: vi.fn() }));
vi.mock("@/server/services/supply-chain.service", () => ({ getSupplyChain: vi.fn() }));
vi.mock("@/server/services/companies.service", () => ({ getCompanies: vi.fn() }));

import { GET as getOverview } from "@/app/api/overview/route";
import { GET as getSupplyChain } from "@/app/api/supply-chain/route";
import { GET as getCompanies } from "@/app/api/companies/route";
import { getOverview as overviewService } from "@/server/services/overview.service";
import { sectorExists } from "@/server/repositories/overview.repository";
import { getSupplyChain as supplyChainService } from "@/server/services/supply-chain.service";
import { getCompanies as companiesService } from "@/server/services/companies.service";

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(sectorExists).mockResolvedValue(true);
});

describe("API routes", () => {
  it("overview responde 200 com o contrato", async () => {
    vi.mocked(overviewService).mockResolvedValue({
      kpis: { totalValueUsd: 100, previousPeriodChangePct: null, companyCount: 1 },
      monthlySeries: [{ period: "2024-01", valueUsd: 100 }],
      topSectors: [{ sectorId: "S01", name: "A", valueUsd: 100, sharePct: 100 }],
    });
    const response = await getOverview(
      new Request("http://localhost/api/overview?flow=export&startYear=2024&endYear=2024"),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toHaveProperty("kpis");
  });

  it("overview rejeita flow inválido e parâmetro repetido", async () => {
    const invalid = await getOverview(
      new Request("http://localhost/api/overview?flow=invalid&startYear=2024&endYear=2024"),
    );
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toMatchObject({ code: "INVALID_PARAMETER" });

    const repeated = await getOverview(
      new Request("http://localhost/api/overview?flow=export&flow=import&startYear=2024&endYear=2024"),
    );
    expect(repeated.status).toBe(400);
  });

  it("overview rejeita ano mal formatado, período invertido e sectorId inexistente", async () => {
    for (const query of [
      "flow=export&startYear=2e3&endYear=2024",
      "flow=export&startYear=2025&endYear=2024",
      "flow=export&startYear=2024&endYear=2024&sectorId=S99",
    ]) {
      if (query.includes("sectorId")) vi.mocked(sectorExists).mockResolvedValue(false);
      const response = await getOverview(new Request(`http://localhost/api/overview?${query}`));
      expect(response.status).toBe(400);
    }
  });

  it("supply-chain responde 404 para CNPJ inexistente", async () => {
    vi.mocked(supplyChainService).mockResolvedValue(null);
    const response = await getSupplyChain(
      new Request("http://localhost/api/supply-chain?cnpj=99000001000999"),
    );
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ code: "COMPANY_NOT_FOUND" });
  });

  it("supply-chain valida CNPJ e levels=2", async () => {
    const malformed = await getSupplyChain(
      new Request("http://localhost/api/supply-chain?cnpj=123"),
    );
    expect(malformed.status).toBe(400);
    const reserved = await getSupplyChain(
      new Request("http://localhost/api/supply-chain?cnpj=99000001000195&levels=2"),
    );
    expect(reserved.status).toBe(400);
  });

  it("companies lista o contrato 200", async () => {
    vi.mocked(companiesService).mockResolvedValue([
      { cnpj: "99.000.001/0001-95", legalName: "A", state: "PR", sectorId: "S01" },
    ]);
    const response = await getCompanies(new Request("http://localhost/api/companies"));
    expect(response.status).toBe(200);
  });

  it("500 não expõe detalhes internos", async () => {
    vi.mocked(overviewService).mockRejectedValue(
      new Error("database password=secret; SELECT senha_secreta"),
    );
    const response = await getOverview(
      new Request("http://localhost/api/overview?flow=export&startYear=2024&endYear=2024"),
    );
    expect(response.status).toBe(500);
    const body = await response.text();
    expect(body).not.toContain("secret");
    expect(body).not.toContain("SELECT");
  });
});
