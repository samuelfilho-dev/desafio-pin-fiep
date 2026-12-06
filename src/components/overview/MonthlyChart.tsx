 "use client";

import { max } from "d3-array";
import { scaleBand, scaleLinear } from "d3-scale";
import { line } from "d3-shape";
import { useMemo, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import type { OverviewResponse } from "@/types/api";
import { useElementWidth } from "@/hooks/useElementWidth";
import { formatMonth, formatUsd } from "@/lib/format";
import { ChartFigure } from "@/components/charts/ChartFigure";

export function MonthlyChart({
  data,
  sectorName,
}: {
  data: OverviewResponse["monthlySeries"];
  sectorName?: string;
}) {
  const { ref, width } = useElementWidth<HTMLDivElement>();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const height = 330;
  const margin = { top: 12, right: 16, bottom: 42, left: 68 };
  const innerWidth = Math.max(1, width - margin.left - margin.right);
  const innerHeight = height - margin.top - margin.bottom;

  const geometry = useMemo(() => {
    const yMax = max(data, (item) => item.valueUsd) ?? 0;
    const x = scaleBand<string>().domain(data.map((item) => item.period)).range([0, innerWidth]).padding(0.15);
    const y = scaleLinear().domain([0, yMax || 1]).nice().range([innerHeight, 0]);
    const linePath = line<(typeof data)[number]>()
      .x((item) => (x(item.period) ?? 0) + x.bandwidth() / 2)
      .y((item) => y(item.valueUsd))(data) ?? "";
    return { x, y, linePath, yMax };
  }, [data, innerHeight, innerWidth]);

  const onPointerMove = (event: ReactPointerEvent<SVGRectElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const pointerX = event.clientX - rect.left - margin.left;
    const positions = data.map((item) => (geometry.x(item.period) ?? 0) + geometry.x.bandwidth() / 2);
    let nearest = 0;
    let distance = Number.POSITIVE_INFINITY;
    positions.forEach((position, index) => {
      const nextDistance = Math.abs(position - pointerX);
      if (nextDistance < distance) {
        distance = nextDistance;
        nearest = index;
      }
    });
    setActiveIndex(nearest);
  };

  const active = activeIndex === null ? null : data[activeIndex];
  const yTicks = geometry.y.ticks(5);
  const monthPositions = data.map((item, index) => ({
    item,
    x: (geometry.x(item.period) ?? 0) + geometry.x.bandwidth() / 2,
    index,
  }));

  const description = active
    ? `${formatMonth(active.period, false)}: ${formatUsd(active.valueUsd)}${sectorName ? ` em ${sectorName}` : ""}.`
    : `Evolução mensal${sectorName ? ` de ${sectorName}` : ""} no período selecionado.`;

  return (
    <div ref={ref} className="min-w-0">
      {width > 0 && (
        <ChartFigure
          title="Evolução mensal"
          description={description}
          tableCaption="Valores mensais em dólares FOB"
          headers={["Mês", "Valor USD"]}
          rows={data.map((item) => [formatMonth(item.period, false), formatUsd(item.valueUsd)])}
          csvName={`evolucao_mensal_${Date.now()}.csv`}
        >
          <div className="relative">
            {active && (
              <div
                className="pointer-events-none absolute z-10 rounded-md border border-border bg-card px-3 py-2 text-xs shadow-lg"
                style={{
                  left: Math.max(8, Math.min(width - 150, (geometry.x(active.period) ?? 0) + geometry.x.bandwidth() / 2)),
                  top: 18,
                }}
              >
                <p className="font-medium text-muted-foreground">{formatMonth(active.period, false)}</p>
                <p className="mt-1 font-semibold text-foreground">{formatUsd(active.valueUsd)}</p>
              </div>
            )}
            <svg width={width} height={height} role="img" aria-label={description}>
              <g transform={`translate(${margin.left},${margin.top})`}>
                {yTicks.map((tick) => (
                  <g key={tick} transform={`translate(0,${geometry.y(tick)})`}>
                    <line x2={innerWidth} stroke="var(--border)" strokeDasharray="3 3" />
                    <text x="-10" dy="0.32em" textAnchor="end" fill="var(--muted-foreground)" fontSize="11">
                      {formatUsd(tick, true)}
                    </text>
                  </g>
                ))}
                <path d={geometry.linePath} fill="none" stroke="var(--primary)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
                {data.map((item) => (
                  <circle
                    key={item.period}
                    cx={(geometry.x(item.period) ?? 0) + geometry.x.bandwidth() / 2}
                    cy={geometry.y(item.valueUsd)}
                    r={item.valueUsd === 0 ? 3 : 3.5}
                    fill={item.valueUsd === 0 ? "var(--card)" : "var(--primary)"}
                    stroke="var(--primary)"
                    strokeWidth="2"
                  />
                ))}
                {monthPositions.map(({ item, x, index }) => {
                  const show =
                    data.length <= 12 ||
                    item.period.endsWith("-01") ||
                    (index === data.length - 1);
                  return show ? (
                    <text key={item.period} x={x} y={innerHeight + 28} textAnchor="middle" fill="var(--muted-foreground)" fontSize="10">
                      {formatMonth(item.period)}
                    </text>
                  ) : null;
                })}
                {active && (
                  <line
                    x1={(geometry.x(active.period) ?? 0) + geometry.x.bandwidth() / 2}
                    x2={(geometry.x(active.period) ?? 0) + geometry.x.bandwidth() / 2}
                    y1={0}
                    y2={innerHeight}
                    stroke="var(--primary)"
                    strokeOpacity="0.35"
                  />
                )}
                <rect
                  width={innerWidth}
                  height={innerHeight}
                  fill="transparent"
                  onPointerMove={onPointerMove}
                  onPointerLeave={() => setActiveIndex(null)}
                />
              </g>
            </svg>
          </div>
        </ChartFigure>
      )}
    </div>
  );
}