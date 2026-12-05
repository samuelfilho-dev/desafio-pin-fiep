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
  const activeSector = data?.topSectors.find((sector) => sector.sectorId === filters.sectorId);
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
    <div className="min-h-screen bg-[#f7f9f8] text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <div className="grid size-9 place-items-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">PIN</div>
            <div>
              <p className="text-sm font-bold leading-tight">Plataforma de Inteligência</p>
              <p className="text-xs text-muted-foreground">Sistema Fiep</p>
            </div>
          </div>
          <Link href="/supply-chain" className="flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
            <Network className="size-4" />
            Cadeia produtiva
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-[1280px] px-6 py-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Dashboard</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight">Visão geral</h1>
            <p className="mt-1 text-sm text-muted-foreground">Comércio exterior do setor industrial</p>
          </div>
          <Filters filters={filters} onChange={setFilters} />
        </div>

        {loading ? (
          <Loading />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : isEmpty || !data ? (
          <EmptyState />
        ) : (
          <div className="grid gap-4">
            <Kpis kpis={data.kpis} />
            <div className="grid gap-4 lg:grid-cols-[1.55fr_1fr]">
              <section className="min-w-0 rounded-xl border border-border bg-card p-5">
                <MonthlyChart data={data.monthlySeries} sectorName={activeSector?.name} />
              </section>
              <section className="min-w-0 rounded-xl border border-border bg-card p-5">
                <TopSectorsChart sectors={data.topSectors} activeSectorId={filters.sectorId} onToggleSector={toggleSector} />
              </section>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}