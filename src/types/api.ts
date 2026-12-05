export interface ApiErrorDetail {
  parameter: string;
  message: string;
}

export interface ApiError {
  code: "INVALID_PARAMETER" | "COMPANY_NOT_FOUND" | "INTERNAL_ERROR";
  message: string;
  details: ApiErrorDetail[];
}

export interface OverviewResponse {
  kpis: {
    totalValueUsd: number;
    previousPeriodChangePct: number | null;
    companyCount: number;
  };
  monthlySeries: Array<{
    period: string;
    valueUsd: number;
  }>;
  topSectors: Array<{
    sectorId: string;
    name: string;
    valueUsd: number;
    sharePct: number;
  }>;
}

export interface SupplyChainResponse {
  company: {
    cnpj: string;
    legalName: string;
    sectorId: string;
  };
  nodes: Array<{
    sectorId: string;
    name: string;
    level: -1 | 0 | 1;
    companyCount: number;
  }>;
  edges: Array<{
    source: string;
    target: string;
    intensity: number;
  }>;
}

export interface CompanyListItem {
  cnpj: string;
  legalName: string;
  state: string;
  sectorId: string;
}