import "server-only";

import type { OverviewResponse } from "@/types/api";
import * as overviewRepository from "@/server/repositories/overview.repository";

interface OverviewParams {
  flow: "export" | "import";
  startYear: number;
  endYear: number;
  state?: string;
  sectorId?: string;
}

function periodIndex(year: number, month: number): number {
  return year * 12 + month - 1;
}

function formatPeriod(year: number, month: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`;
}

function isPeriodCovered(
  coverage: { firstPeriod: string | null; lastPeriod: string | null },
  startYear: number,
  endYear: number,
): boolean {
  if (!coverage.firstPeriod || !coverage.lastPeriod) {
    return false;
  }

  const periodFromCoverage = (value: string) => {
    const [year, month = "1"] = value.split("-");
    return periodIndex(Number(year), Number(month));
  };

  return (
    periodIndex(startYear, 1) >= periodFromCoverage(coverage.firstPeriod) &&
    periodIndex(endYear, 12) <= periodFromCoverage(coverage.lastPeriod)
  );
}

export async function getOverview(
  params: OverviewParams,
): Promise<OverviewResponse> {
  const duration = params.endYear - params.startYear + 1;
  const previousStartYear = params.startYear - duration;

  const [totals, coverage, monthlyAggregates, sectors] = await Promise.all([
    overviewRepository.getOverviewTotals(
      params.flow,
      params.state,
      params.startYear,
      params.endYear,
      previousStartYear,
    ),
    overviewRepository.getCoverage(),
    overviewRepository.getMonthlyAggregates(
      params.flow,
      params.state,
      params.startYear,
      params.endYear,
      params.sectorId,
    ),
    overviewRepository.getTopSectors(
      params.flow,
      params.state,
      params.startYear,
      params.endYear,
    ),
  ]);

  const previousEndYear = params.startYear - 1;
  const previousPeriodCovered = isPeriodCovered(
    coverage,
    previousStartYear,
    previousEndYear,
  );

  const previousPeriodChangePct =
    !previousPeriodCovered || totals.previousTotal === 0
      ? null
      : ((totals.currentTotal - totals.previousTotal) / totals.previousTotal) *
        100;

  const monthlyValues = new Map(
    monthlyAggregates.map((item) => [
      formatPeriod(item.year, item.month),
      item.valueUsd,
    ]),
  );
  const monthlySeries: OverviewResponse["monthlySeries"] = [];
  for (let year = params.startYear; year <= params.endYear; year += 1) {
    for (let month = 1; month <= 12; month += 1) {
      const period = formatPeriod(year, month);
      monthlySeries.push({
        period,
        valueUsd: monthlyValues.get(period) ?? 0,
      });
    }
  }

  return {
    kpis: {
      totalValueUsd: totals.currentTotal,
      previousPeriodChangePct,
      companyCount: totals.companyCount,
    },
    monthlySeries,
    topSectors: sectors.map((sector) => ({
      ...sector,
      sharePct:
        totals.currentTotal === 0
          ? 0
          : (sector.valueUsd / totals.currentTotal) * 100,
    })),
  };
}
