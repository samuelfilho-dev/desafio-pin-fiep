import "server-only";

import { query } from "@/lib/db";

export interface OverviewTotals {
  currentTotal: number;
  previousTotal: number;
  companyCount: number;
}

export type Coverage = {
  firstPeriod: string | null;
  lastPeriod: string | null;
};

export interface MonthlyAggregate {
  year: number;
  month: number;
  valueUsd: number;
}

export interface SectorAggregate {
  sectorId: string;
  name: string;
  valueUsd: number;
}

export async function getOverviewTotals(
  flow: string,
  state: string | undefined,
  startYear: number,
  endYear: number,
  previousStartYear: number,
): Promise<OverviewTotals> {
  const { rows } = await query<{
    current_total: number;
    previous_total: number;
    company_count: number;
  }>(
    `SELECT
       COALESCE(SUM(fob_value_usd) FILTER (WHERE year BETWEEN $3 AND $4), 0)::float8 AS current_total,
       COALESCE(SUM(fob_value_usd) FILTER (WHERE year BETWEEN $5 AND $6), 0)::float8 AS previous_total,
       (COUNT(DISTINCT cnpj) FILTER (WHERE year BETWEEN $3 AND $4))::int AS company_count
     FROM foreign_trade
     WHERE flow = $1
       AND ($2::text IS NULL OR state = $2)
       AND year BETWEEN $5 AND $4`,
    [flow, state ?? null, startYear, endYear, previousStartYear, startYear - 1],
  );

  return {
    currentTotal: Number(rows[0].current_total),
    previousTotal: Number(rows[0].previous_total),
    companyCount: rows[0].company_count,
  };
}

export async function getCoverage(): Promise<Coverage> {
  const { rows } = await query<Coverage>(
    `SELECT
       to_char(MIN(make_date(year::int, month::int, 1)), 'YYYY-MM') AS "firstPeriod",
       to_char(MAX(make_date(year::int, month::int, 1)), 'YYYY-MM') AS "lastPeriod"
     FROM foreign_trade`,
  );
  return rows[0];
}

export async function getMonthlyAggregates(
  flow: string,
  state: string | undefined,
  startYear: number,
  endYear: number,
  sectorId?: string,
): Promise<MonthlyAggregate[]> {
  const { rows } = await query<{
    year: number;
    month: number;
    value_usd: number;
  }>(
    `SELECT year::int AS year, month::int AS month, SUM(fob_value_usd)::float8 AS value_usd
     FROM foreign_trade
     WHERE flow = $1
       AND ($2::text IS NULL OR state = $2)
       AND year BETWEEN $3 AND $4
       AND ($5::text IS NULL OR sector_id = $5)
     GROUP BY year, month
     ORDER BY year, month`,
    [flow, state ?? null, startYear, endYear, sectorId ?? null],
  );

  return rows.map((row) => ({
    year: row.year,
    month: row.month,
    valueUsd: Number(row.value_usd),
  }));
}

export async function getTopSectors(
  flow: string,
  state: string | undefined,
  startYear: number,
  endYear: number,
): Promise<SectorAggregate[]> {
  const { rows } = await query<{
    sector_id: string;
    name: string;
    value_usd: number;
  }>(
    `SELECT ft.sector_id, s.name, SUM(ft.fob_value_usd)::float8 AS value_usd
     FROM foreign_trade AS ft
     JOIN sectors AS s ON s.id = ft.sector_id
     WHERE ft.flow = $1
       AND ($2::text IS NULL OR ft.state = $2)
       AND ft.year BETWEEN $3 AND $4
     GROUP BY ft.sector_id, s.name
     ORDER BY value_usd DESC, ft.sector_id ASC
     LIMIT 10`,
    [flow, state ?? null, startYear, endYear],
  );

  return rows.map((row) => ({
    sectorId: row.sector_id,
    name: row.name,
    valueUsd: Number(row.value_usd),
  }));
}

export async function sectorExists(sectorId: string): Promise<boolean> {
  const { rowCount } = await query(
    "SELECT 1 FROM sectors WHERE id = $1",
    [sectorId],
  );
  return rowCount === 1;
}