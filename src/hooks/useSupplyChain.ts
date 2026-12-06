"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  ApiError,
  CompanyListItem,
  SupplyChainResponse,
} from "@/types/api";
import { useQuery, useQueryClient } from "@tanstack/react-query";

export const supplyChainKeys = {
  companies: ["companies"] as const,
  chain: (cnpj: string) => ["supply-chain", cnpj] as const,
};

const requestError: ApiError = {
  code: "INTERNAL_ERROR",
  message: "Não foi possível conectar ao serviço. Tente novamente.",
  details: [],
};

function isApiError(value: unknown): value is ApiError {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as ApiError).code === "string" &&
    typeof (value as ApiError).message === "string"
  );
}

async function readError(response: Response): Promise<ApiError> {
  const body: unknown = await response.json().catch(() => null);
  return isApiError(body) ? body : requestError;
}

async function fetchJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal, cache: "no-store" });
  if (!response.ok) throw await readError(response);
  return (await response.json()) as T;
}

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

  const rawError = companiesQuery.error ?? chainQuery.error;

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
