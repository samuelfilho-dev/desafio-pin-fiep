import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/repositories/overview.repository", () => ({
  getOverviewTotals: vi.fn(),
  getCoverage: vi.fn(),
  getMonthlyAggregates: vi.fn(),
  getTopSectors: vi.fn(),
}));

import * as repository from "@/server/repositories/overview.repository";
import { getOverview } from "@/server/services/overview.service";

const mocked = vi.mocked(repository);

beforeEach(() => {
  vi.clearAllMocks();
  mocked.getCoverage.mockResolvedValue({
    firstPeriod: "2021-01",
    lastPeriod: "2025-12",
  });
  mocked.getMonthlyAggregates.mockResolvedValue([]);
  mocked.getTopSectors.mockResolvedValue([]);
});

describe("overview service", () => {
  it.each([
    { name: "atual positivo e anterior positivo", current: 150, previous: 100, coverage: "2021-01", end: "2025-12", expected: 50 },
    { name: "anterior fora da cobertura", current: 150, previous: 100, coverage: "2021-01", end: "2022-12", expected: null },
    { name: "anterior zero", current: 150, previous: 0, coverage: "2021-01", end: "2025-12", expected: null },
    { name: "atual zero", current: 0, previous: 100, coverage: "2021-01", end: "2025-12", expected: -100 },
  ])("$name", async ({ current, previous, coverage, end, expected }) => {
    mocked.getOverviewTotals.mockResolvedValue({
      currentTotal: current,
      previousTotal: previous,
      companyCount: 2,
    });
    mocked.getCoverage.mockResolvedValue({ firstPeriod: coverage, lastPeriod: end });

    const response = await getOverview({
      flow: "export",
      startYear: 2024,
      endYear: 2024,
    });
    expect(response.kpis.previousPeriodChangePct).toBe(expected);
  });

  it("gera todos os meses com zero nas lacunas", async () => {
    mocked.getOverviewTotals.mockResolvedValue({
      currentTotal: 100,
      previousTotal: 100,
      companyCount: 1,
    });
    mocked.getMonthlyAggregates.mockResolvedValue([
      { year: 2023, month: 1, valueUsd: 40 },
      { year: 2024, month: 12, valueUsd: 60 },
    ]);

    const response = await getOverview({
      flow: "export",
      startYear: 2023,
      endYear: 2024,
    });
    expect(response.monthlySeries).toHaveLength(24);
    expect(response.monthlySeries[0]).toEqual({ period: "2023-01", valueUsd: 40 });
    expect(response.monthlySeries[1]).toEqual({ period: "2023-02", valueUsd: 0 });
    expect(response.monthlySeries[23]).toEqual({ period: "2024-12", valueUsd: 60 });
  });

  it("calcula participação sobre o total de todos os setores", async () => {
    mocked.getOverviewTotals.mockResolvedValue({
      currentTotal: 1000,
      previousTotal: 500,
      companyCount: 5,
    });
    mocked.getTopSectors.mockResolvedValue([
      { sectorId: "S01", name: "A", valueUsd: 600 },
      { sectorId: "S02", name: "B", valueUsd: 400 },
    ]);

    const response = await getOverview({
      flow: "export",
      startYear: 2024,
      endYear: 2024,
    });
    expect(response.topSectors.map((sector) => sector.sharePct)).toEqual([60, 40]);
  });
});
