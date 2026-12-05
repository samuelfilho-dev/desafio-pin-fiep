import "server-only";

import { formatCnpj } from "@/lib/format";
import type { CompanyListItem } from "@/types/api";
import * as companiesRepository from "@/server/repositories/companies.repository";

export async function getCompanies(): Promise<CompanyListItem[]> {
  const companies = await companiesRepository.listCompanies();
  return companies.map((company) => ({
    ...company,
    cnpj: formatCnpj(company.cnpj),
  }));
}
