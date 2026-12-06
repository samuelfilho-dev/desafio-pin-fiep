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

async function readError(response: Response): Promise<ApiError> {
  try {
    const body: unknown = await response.json();
    if (
      typeof body === "object" &&
      body !== null &&
      "code" in body &&
      "message" in body &&
      typeof body.code === "string" &&
      typeof body.message === "string"
    ) {
      return body as ApiError;
    }
  } catch {
    return requestError;
  }
  return requestError;
}

function isApiError(value: unknown): value is ApiError {
  return (
    typeof value === "object" &&
    value !== null &&
    "code" in value &&
    "message" in value &&
    typeof value.code === "string" &&
    typeof value.message === "string"
  );
}

function toApiError(cause: unknown): ApiError {
  return isApiError(cause) ? cause : requestError;
}

async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  let response: Response;

  try {
    response = await fetch(url, { signal, cache: "no-store" });
  } catch (cause) {
    if (signal?.aborted) throw cause;
    throw requestError;
  }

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
    error: rawError ? toApiError(rawError) : null,
    loadingCompanies: companiesQuery.isPending,
    loadingChain: chainQuery.isFetching,
    reload,
  };
}
