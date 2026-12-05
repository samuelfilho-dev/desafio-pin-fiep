import "server-only";

import { formatCnpj } from "@/lib/format";
import type { SupplyChainResponse } from "@/types/api";
import * as companiesRepository from "@/server/repositories/companies.repository";
import * as supplyChainRepository from "@/server/repositories/supply-chain.repository";

export async function getSupplyChain(
  cnpj: string,
): Promise<SupplyChainResponse | null> {
  const company = await companiesRepository.getCompanyByCnpj(cnpj);
  if (!company) {
    return null;
  }

  const [upstream, downstream, centerCompanyCount] = await Promise.all([
    supplyChainRepository.getAdjacentSectors(company.sectorId, "upstream"),
    supplyChainRepository.getAdjacentSectors(company.sectorId, "downstream"),
    companiesRepository.countCompaniesInSector(company.sectorId),
  ]);

  const nodes: SupplyChainResponse["nodes"] = [
    ...upstream.map((sector) => ({
      sectorId: sector.sectorId,
      name: sector.name,
      level: -1 as const,
      companyCount: sector.companyCount,
    })),
    {
      sectorId: company.sectorId,
      name: company.sectorName,
      level: 0,
      companyCount: centerCompanyCount,
    },
    ...downstream.map((sector) => ({
      sectorId: sector.sectorId,
      name: sector.name,
      level: 1 as const,
      companyCount: sector.companyCount,
    })),
  ];

  const edges: SupplyChainResponse["edges"] = [
    ...upstream.map((sector) => ({
      source: sector.sectorId,
      target: company.sectorId,
      intensity: sector.intensity,
    })),
    ...downstream.map((sector) => ({
      source: company.sectorId,
      target: sector.sectorId,
      intensity: sector.intensity,
    })),
  ].sort(
    (left, right) =>
      right.intensity - left.intensity ||
      left.source.localeCompare(right.source) ||
      left.target.localeCompare(right.target),
  );

  return {
    company: {
      cnpj: formatCnpj(company.cnpj),
      legalName: company.legalName,
      sectorId: company.sectorId,
    },
    nodes,
    edges,
  };
}