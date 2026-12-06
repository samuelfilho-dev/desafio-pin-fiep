"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchJson } from "@/lib/api-client";
import type { OverviewResponse } from "@/types/api";

export interface OverviewFilters {
  flow: "export" | "import";
  startYear: number;
  endYear: number;
  state?: string;
  sectorId?: string;
}

export function useOverview(filters: OverviewFilters) {
  const { flow, startYear, endYear, state, sectorId } = filters;

  const query = useQuery({
    queryKey: ["overview", { flow, startYear, endYear, state, sectorId }],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({
        flow,
        startYear: String(startYear),
        endYear: String(endYear),
      });
      if (state) params.set("state", state);
      if (sectorId) params.set("sectorId", sectorId);

      return fetchJson<OverviewResponse>(`/api/overview?${params}`, signal);
    },
  });

  return {
    data: query.data ?? null,
    error: query.error ?? null,
    loading: query.isFetching,
    reload: query.refetch,
  };
}
