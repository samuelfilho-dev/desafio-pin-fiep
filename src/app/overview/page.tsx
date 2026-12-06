"use client";

import Link from "next/link";
import { Network } from "lucide-react";
import { Filters } from "@/components/overview/Filters";
import { Kpis } from "@/components/overview/Kpis";
import { MonthlyChart } from "@/components/overview/MonthlyChart";
import { TopSectorsChart } from "@/components/overview/TopSectorsChart";
import { Loading } from "@/components/shared/Loading";
import { ErrorState } from "@/components/shared/ErrorState";
import { EmptyState } from "@/components/shared/EmptyState";
import { useOverview, type OverviewFilters } from "@/hooks/useOverview";
import { useState } from "react";

export default function OverviewPage() {
  const [filters, setFilters] = useState<OverviewFilters>({
    flow: "export",
    startYear: 2023,
    endYear: 2025,
  });
  const { data, error, loading, reload } = useOverview(filters);
  const activeSector = data?.topSectors.find(
    (sector) => sector.sectorId === filters.sectorId,
  );
  const toggleSector = (sectorId: string) => {
    setFilters((current) => ({
      ...current,
      sectorId: current.sectorId === sectorId ? undefined : sectorId,
    }));
  };

  const isEmpty =
    data !== null &&
    data.kpis.totalValueUsd === 0 &&
    data.monthlySeries.every((item) => item.valueUsd === 0) &&
    data.topSectors.length === 0;

  return (
    <div className="min-h-screen bg-[#f1f5f2] text-foreground">
      <header className="border-b border-[#31554b] bg-[#173d34] text-white">
        <div className="mx-auto flex min-h-20 max-w-[1360px] flex-wrap items-center justify-between gap-4 px-5 py-3 sm:px-8">
          <Link
            href="/overview"
            className="flex min-h-11 items-center gap-3 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
          >
            <span className="grid size-10 place-items-center rounded-md bg-[#d7e9dd] text-sm font-extrabold tracking-tight text-[#173d34]">
              PIN
            </span>
            <span>
              <span className="block text-sm font-semibold leading-tight">
                Plataforma de Inteligência
              </span>
              <span className="mt-1 block text-xs text-[#c2d5cb]">
                Sistema Fiep
              </span>
            </span>
          </Link>
          <nav
            aria-label="Navegação principal"
            className="flex items-center gap-1"
          >
            <Link
              href="/overview"
              aria-current="page"
              className="flex min-h-11 items-center rounded-md border border-white/20 bg-white/10 px-4 text-sm font-medium text-white transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Visão geral
            </Link>
            <Link
              href="/supply-chain"
              className="flex min-h-11 items-center gap-2 rounded-md px-4 text-sm font-medium text-[#d3e1da] transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <Network className="size-4" aria-hidden="true" />
              Cadeia produtiva
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-340 px-5 py-8 sm:px-8 sm:py-10">
        <section
          aria-labelledby="filters-title"
          className="mb-6 rounded-xl border border-[#d8e2dc] bg-white p-4 sm:p-5"
        >
          <div className="mb-4 border-b border-[#e5ebe7] pb-3">
            <h2
              id="filters-title"
              className="text-sm font-semibold text-[#173d34]"
            >
              Refinar a análise
            </h2>
            <p className="mt-1 text-sm text-[#62736c]">
              Escolha o fluxo, o período e a UF para atualizar os indicadores.
            </p>
          </div>
          <Filters filters={filters} onChange={setFilters} />
        </section>

        {loading && data && (
          <p
            role="status"
            className="mb-3 text-right text-xs font-medium text-[#52655e]"
          >
            Atualizando os indicadores…
          </p>
        )}

        {loading && !data ? (
          <Loading />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : isEmpty || !data ? (
          <EmptyState />
        ) : (
          <div className="grid gap-4">
            <Kpis kpis={data.kpis} />
            <div className="grid gap-4 lg:grid-cols-[1.55fr_1fr]">
              <section className="min-w-0 rounded-xl border border-[#d8e2dc] bg-white p-4 sm:p-5">
                <MonthlyChart
                  data={data.monthlySeries}
                  sectorName={activeSector?.name}
                />
              </section>
              <section className="min-w-0 rounded-xl border border-[#d8e2dc] bg-white p-4 sm:p-5">
                <TopSectorsChart
                  sectors={data.topSectors}
                  activeSectorId={filters.sectorId}
                  onToggleSector={toggleSector}
                />
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
