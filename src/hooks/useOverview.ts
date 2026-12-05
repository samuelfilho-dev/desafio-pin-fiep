"use client";

import { useCallback, useEffect, useState } from "react";
import type { ApiError, OverviewResponse } from "@/types/api";

export interface OverviewFilters {
  flow: "export" | "import";
  startYear: number;
  endYear: number;
  state?: string;
  sectorId?: string;
}

export function useOverview(filters: OverviewFilters) {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({
      flow: filters.flow,
      startYear: String(filters.startYear),
      endYear: String(filters.endYear),
    });
    if (filters.state) params.set("state", filters.state);
    if (filters.sectorId) params.set("sectorId", filters.sectorId);

    try {
      const response = await fetch(`/api/overview?${params}`, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) {
        setError(body as ApiError);
        setData(null);
        return;
      }
      setData(body as OverviewResponse);
    } catch {
      setError({
        code: "INTERNAL_ERROR",
        message: "Não foi possível carregar os dados.",
        details: [],
      });
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [filters.endYear, filters.flow, filters.sectorId, filters.startYear, filters.state]);

  useEffect(() => {
    void load();
  }, [load]);

  return { data, error, loading, reload: load };
}