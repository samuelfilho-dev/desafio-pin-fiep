"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  ApiError,
  CompanyListItem,
  SupplyChainResponse,
} from "@/types/api";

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

export function useSupplyChain() {
  const [companies, setCompanies] = useState<CompanyListItem[]>([]);
  const [selectedCnpj, setSelectedCnpj] = useState("");
  const [data, setData] = useState<SupplyChainResponse | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loadingCompanies, setLoadingCompanies] = useState(true);
  const [loadingChain, setLoadingChain] = useState(false);
  const [reloadId, setReloadId] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoadingCompanies(true);
    setError(null);

    void fetch("/api/companies", { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) {
          throw await readError(response);
        }
        return (await response.json()) as CompanyListItem[];
      })
      .then((items) => {
        setCompanies(items);
        setSelectedCnpj((current) => current || items[0]?.cnpj || "");
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          typeof cause === "object" && cause !== null && "message" in cause
            ? (cause as ApiError)
            : requestError,
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingCompanies(false);
      });

    return () => controller.abort();
  }, [reloadId]);

  useEffect(() => {
    if (!selectedCnpj || loadingCompanies) return;

    const controller = new AbortController();
    const params = new URLSearchParams({ cnpj: selectedCnpj });
    setLoadingChain(true);
    setData(null);
    setError(null);

    void fetch(`/api/supply-chain?${params}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) throw await readError(response);
        return (await response.json()) as SupplyChainResponse;
      })
      .then(setData)
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          typeof cause === "object" && cause !== null && "message" in cause
            ? (cause as ApiError)
            : requestError,
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingChain(false);
      });

    return () => controller.abort();
  }, [loadingCompanies, reloadId, selectedCnpj]);

  const reload = useCallback(() => setReloadId((current) => current + 1), []);

  return {
    companies,
    selectedCnpj,
    setSelectedCnpj,
    data,
    error,
    loadingCompanies,
    loadingChain,
    reload,
  };
}
