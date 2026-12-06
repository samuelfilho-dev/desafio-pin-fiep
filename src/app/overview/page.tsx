"use client";

import { useState } from "react";
import { Filters } from "@/components/overview/Filters";
import { Kpis } from "@/components/overview/Kpis";
import { MonthlyChart } from "@/components/overview/MonthlyChart";
import { TopSectorsChart } from "@/components/overview/TopSectorsChart";
import { AppHeader } from "@/components/shared/AppHeader";
import { Card } from "@/components/shared/Card";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { Loading } from "@/components/shared/Loading";
import { useOverview, type OverviewFilters } from "@/hooks/useOverview";

const INITIAL_FILTERS: OverviewFilters = {
  flow: "export",
  startYear: 2023,
  endYear: 2025,
};

type OverviewData = NonNullable<ReturnType<typeof useOverview>["data"]>;

const isOverviewEmpty = ({ kpis, monthlySeries, topSectors }: OverviewData) =>
  kpis.totalValueUsd === 0 &&
  monthlySeries.every((item) => item.valueUsd === 0) &&
  topSectors.length === 0;

export default function OverviewPage() {
  const [filters, setFilters] = useState<OverviewFilters>(INITIAL_FILTERS);
  const { data, error, loading, reload } = useOverview(filters);

  const activeSector = data?.topSectors.find(
    (sector) => sector.sectorId === filters.sectorId,
  );

  const toggleSector = (sectorId: string) =>
    setFilters((current) => ({
      ...current,
      sectorId: current.sectorId === sectorId ? undefined : sectorId,
    }));

  const renderContent = () => {
    if (loading && !data) return <Loading />;
    if (error) return <ErrorState error={error} onRetry={reload} />;
    if (!data || isOverviewEmpty(data)) return <EmptyState />;

    return (
      <div className="grid gap-4">
        <Kpis kpis={data.kpis} />
        <div className="grid gap-4 lg:grid-cols-[1.55fr_1fr]">
          <Card>
            <MonthlyChart
              data={data.monthlySeries}
              sectorName={activeSector?.name}
            />
          </Card>
          <Card>
            <TopSectorsChart
              sectors={data.topSectors}
              activeSectorId={filters.sectorId}
              onToggleSector={toggleSector}
            />
          </Card>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-surface text-foreground">
      <AppHeader />

      <main className="mx-auto max-w-340 px-5 py-8 sm:px-8 sm:py-10">
        <Card aria-labelledby="filters-title" className="mb-6">
          <div className="mb-4 border-b border-line-soft pb-3">
            <h2 id="filters-title" className="text-sm font-semibold text-brand">
              Refinar a análise
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Escolha o fluxo, o período e a UF para atualizar os indicadores.
            </p>
          </div>
          <Filters filters={filters} onChange={setFilters} />
        </Card>

        {loading && data && (
          <p
            role="status"
            className="mb-3 text-right text-xs font-medium text-ink-subtle"
          >
            Atualizando os indicadores…
          </p>
        )}

        {renderContent()}
      </main>
    </div>
  );
}
