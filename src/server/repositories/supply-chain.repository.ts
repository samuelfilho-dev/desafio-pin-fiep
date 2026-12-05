import "server-only";

import { query } from "@/lib/db";

export interface AdjacentSector {
  sectorId: string;
  name: string;
  intensity: number;
  companyCount: number;
}

export async function getAdjacentSectors(
  sectorId: string,
  direction: "upstream" | "downstream",
): Promise<AdjacentSector[]> {
  const neighborColumn =
    direction === "upstream" ? "origin_sector_id" : "destination_sector_id";
  const matchColumn =
    direction === "upstream"
      ? "destination_sector_id"
      : "origin_sector_id";

  const { rows } = await query<{
    sector_id: string;
    name: string;
    intensity: number;
    company_count: number;
  }>(
    `SELECT sc.${neighborColumn} AS sector_id,
            s.name,
            sc.intensity::float8 AS intensity,
            COUNT(c.cnpj)::int AS company_count
     FROM supply_chain AS sc
     JOIN sectors AS s ON s.id = sc.${neighborColumn}
     LEFT JOIN companies AS c ON c.sector_id = sc.${neighborColumn}
     WHERE sc.${matchColumn} = $1
     GROUP BY sc.${neighborColumn}, s.name, sc.intensity
     ORDER BY sc.intensity DESC, sc.${neighborColumn} ASC`,
    [sectorId],
  );

  return rows.map((row) => ({
    sectorId: row.sector_id,
    name: row.name,
    intensity: Number(row.intensity),
    companyCount: row.company_count,
  }));
}