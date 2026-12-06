 "use client";

import { Building2, DollarSign, TrendingDown, TrendingUp } from "lucide-react";
import type { OverviewResponse } from "@/types/api";
import { formatPercent, formatUsd } from "@/lib/format";
import { KpiCard } from "@/components/shared/KpiCard";

export function Kpis({ kpis }: { kpis: OverviewResponse["kpis"] }) {
  const change = kpis.previousPeriodChangePct;
  const TrendIcon = change !== null && change < 0 ? TrendingDown : TrendingUp;
  const changeValue =
    change === null
      ? "Indisponível"
      : `${change >= 0 ? "+" : ""}${formatPercent(change)}`;

  return (
    <section className="grid overflow-hidden rounded-xl border border-[#d8e2dc] bg-white sm:grid-cols-3 sm:divide-x sm:divide-[#e5ebe7]" aria-label="Indicadores da visão geral">
      <KpiCard label="Valor total" value={formatUsd(kpis.totalValueUsd, true)} detail="US$ FOB no período" icon={DollarSign} tone="green" />
      <KpiCard label="Variação no período" value={changeValue} detail={change === null ? "Período anterior fora da cobertura ou sem valor" : "Em relação ao período anterior"} icon={TrendIcon} tone={change !== null && change < 0 ? "amber" : "blue"} />
      <KpiCard label="Empresas" value={kpis.companyCount.toLocaleString("pt-BR")} detail="Com operação no período" icon={Building2} tone="amber" />
    </section>
  );
}