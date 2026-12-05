import "server-only";

import { query } from "@/lib/db";

export interface CompanyRecord {
  cnpj: string;
  legalName: string;
  state: string;
  sectorId: string;
  sectorName: string;
}

export async function listCompanies(): Promise<
  Omit<CompanyRecord, "sectorName">[]
> {
  const { rows } = await query<{
    cnpj: string;
    legal_name: string;
    state: string;
    sector_id: string;
  }>(
    `SELECT cnpj, legal_name, state, sector_id
     FROM companies
     ORDER BY legal_name ASC, cnpj ASC`,
  );

  return rows.map((row) => ({
    cnpj: row.cnpj,
    legalName: row.legal_name,
    state: row.state,
    sectorId: row.sector_id,
  }));
}

export async function getCompanyByCnpj(
  cnpj: string,
): Promise<CompanyRecord | null> {
  const { rows } = await query<{
    cnpj: string;
    legal_name: string;
    state: string;
    sector_id: string;
    sector_name: string;
  }>(
    `SELECT c.cnpj, c.legal_name, c.state, c.sector_id, s.name AS sector_name
     FROM companies AS c
     JOIN sectors AS s ON s.id = c.sector_id
     WHERE c.cnpj = $1`,
    [cnpj],
  );
  const row = rows[0];
  if (!row) {
    return null;
  }

  return {
    cnpj: row.cnpj,
    legalName: row.legal_name,
    state: row.state,
    sectorId: row.sector_id,
    sectorName: row.sector_name,
  };
}

export async function countCompaniesInSector(sectorId: string): Promise<number> {
  const { rows } = await query<{ company_count: number }>(
    "SELECT COUNT(*)::int AS company_count FROM companies WHERE sector_id = $1",
    [sectorId],
  );
  return rows[0].company_count;
}