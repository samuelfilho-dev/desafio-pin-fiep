 "use client";

import { scaleBand, scaleLinear } from "d3-scale";
import { useElementWidth } from "@/hooks/useElementWidth";
import type { OverviewResponse } from "@/types/api";
import { formatPercent, formatUsd } from "@/lib/format";
import { ChartFigure } from "@/components/charts/ChartFigure";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";

export function TopSectorsChart({
  sectors,
  activeSectorId,
  onToggleSector,
}: {
  sectors: OverviewResponse["topSectors"];
  activeSectorId?: string;
  onToggleSector: (sectorId: string) => void;
}) {
  const { ref, width } = useElementWidth<HTMLDivElement>();
  const height = 330;
  const margin = { top: 12, right: 74, bottom: 42, left: 150 };
  const innerWidth = Math.max(1, width - margin.left - margin.right);
  const y = scaleBand<string>()
    .domain(sectors.map((sector) => sector.sectorId))
    .range([0, height - margin.top - margin.bottom])
    .padding(0.28);
  const maxValue = sectors[0]?.valueUsd ?? 1;
  const x = scaleLinear().domain([0, maxValue]).nice().range([0, innerWidth]);

  const handleKey = (event: ReactKeyboardEvent<SVGGElement>, sectorId: string) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onToggleSector(sectorId);
    }
  };

  return (
    <div ref={ref} className="min-w-0">
      {width > 0 && (
        <ChartFigure
          title="Top 10 setores"
          description="Clique em uma barra para filtrar a série mensal pelo setor."
          tableCaption="Setores por valor no período"
          headers={["Setor", "Valor USD", "Participação"]}
          rows={sectors.map((sector) => [sector.name, formatUsd(sector.valueUsd), formatPercent(sector.sharePct)])}
          csvName={`top_setores_${Date.now()}.csv`}
        >
          <svg width={width} height={height} role="img" aria-label="Ranking dos dez setores com maior valor">
            <g transform={`translate(${margin.left},${margin.top})`}>
              {sectors.map((sector) => {
                const yPosition = y(sector.sectorId) ?? 0;
                const active = sector.sectorId === activeSectorId;
                const barWidth = x(sector.valueUsd);
                return (
                  <g
                    key={sector.sectorId}
                    role="button"
                    tabIndex={0}
                    aria-pressed={active}
                    aria-label={`${sector.name}, ${formatUsd(sector.valueUsd)}, ${formatPercent(sector.sharePct)} do total. ${active ? "Remover filtro" : "Filtrar série mensal por este setor"}`}
                    onClick={() => onToggleSector(sector.sectorId)}
                    onKeyDown={(event) => handleKey(event, sector.sectorId)}
                    className="cursor-pointer outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2e7058]"
                  >
                    {active && <rect x="-142" y={yPosition - 4} width={innerWidth + 216} height={y.bandwidth() + 8} rx="6" fill="var(--primary)" fillOpacity="0.08" stroke="var(--primary)" strokeWidth="1" />}
                    <text x="-10" y={yPosition + y.bandwidth() / 2 + 4} textAnchor="end" fill="var(--foreground)" fontSize="11">
                      {sector.name.length > 20 ? `${sector.name.slice(0, 20)}…` : sector.name}
                    </text>
                    <rect x="0" y={yPosition} width={barWidth} height={y.bandwidth()} rx="4" fill={active ? "var(--primary)" : "var(--chart-2)"} className="transition-all" />
                    <text x={barWidth + 8} y={yPosition + y.bandwidth() / 2 + 4} fill="var(--foreground)" fontSize="11" fontWeight="600">
                      {formatUsd(sector.valueUsd, true)}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>
        </ChartFigure>
      )}
    </div>
  );
}