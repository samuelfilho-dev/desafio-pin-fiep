"use client";

import { useCallback, useState } from "react";
import type { CompanyListItem, SupplyChainResponse } from "@/types/api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchJson } from "@/lib/api-client";

export const supplyChainKeys = {
  companies: ["companies"] as const,
  chain: (cnpj: string) => ["supply-chain", cnpj] as const,
};

export function useSupplyChain() {
  const queryClients = useQueryClient();
  const [selectedCnpj, setSelectedCnpj] = useState<string | null>(null);

  const companiesQuery = useQuery({
    queryKey: supplyChainKeys.companies,
    queryFn: ({ signal }) =>
      fetchJson<CompanyListItem[]>("/api/companies", signal),
  });

  const companies = companiesQuery.data ?? [];

  const activeCnpj =
    selectedCnpj === null ? companies[0]?.cnpj || "" : selectedCnpj;

  const chainQuery = useQuery({
    queryKey: supplyChainKeys.chain(activeCnpj),
    queryFn: ({ signal }) =>
      fetchJson<SupplyChainResponse>(
        `/api/supply-chain?${new URLSearchParams({ cnpj: activeCnpj })}`,
        signal,
      ),
    enabled: !!activeCnpj,
  });

  const reload = useCallback(() => {
    void queryClients.invalidateQueries({ queryKey: ["supply-chain"] });
    void queryClients.invalidateQueries({
      queryKey: supplyChainKeys.companies,
    });
  }, [queryClients]);

  return {
    companies,
    selectedCnpj: activeCnpj,
    setSelectedCnpj,
    data: chainQuery.data ?? null,
    error: companiesQuery.error ?? chainQuery.error,
    loadingCompanies: companiesQuery.isPending,
    loadingChain: chainQuery.isFetching,
    reload,
  };
}
