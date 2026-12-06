"use client";

import type { ReactNode } from "react";
import type { OverviewFilters } from "@/hooks/useOverview";
import { RotateCcw } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import sectorCatalog from "../../../data/setores.json";

interface FiltersProps {
  filters: OverviewFilters;
  onChange: (filters: OverviewFilters) => void;
}

const states = [
  "AC",
  "AL",
  "AP",
  "AM",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MT",
  "MS",
  "MG",
  "PA",
  "PB",
  "PR",
  "PE",
  "PI",
  "RJ",
  "RN",
  "RS",
  "RO",
  "RR",
  "SC",
  "SP",
  "SE",
  "TO",
];

const selectClass =
  "h-11 w-fit min-w-32 rounded-md border border-[#cbd8d0] bg-white px-4 text-sm text-[#203c33] data-[size=default]:h-11 hover:border-[#8da99a]";

function FilterSelect({
  id,
  label,
  value,
  items,
  className,
  onValueChange,
  children,
}: {
  id: string;
  label: string;
  value: string;
  items: Array<{ label: string; value: string }>;
  className?: string;
  onValueChange: (value: string | null) => void;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-1.5 text-xs font-semibold text-[#52655e]">
      <label htmlFor={id}>{label}</label>
      <Select items={items} value={value} onValueChange={onValueChange}>
        <SelectTrigger id={id} className={`${selectClass} ${className ?? ""}`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent align="start">{children}</SelectContent>
      </Select>
    </div>
  );
}

export function Filters({ filters, onChange }: FiltersProps) {
  const reset = () =>
    onChange({ flow: "export", startYear: 2023, endYear: 2025 });

  return (
    <div className="flex flex-wrap items-end gap-3">
      <FilterSelect
        id="overview-flow"
        label="Fluxo"
        value={filters.flow}
        className="w-44"
        items={[
          { value: "export", label: "Exportação" },
          { value: "import", label: "Importação" },
        ]}
        onValueChange={(value) => {
          if (value === "export" || value === "import") {
            onChange({ ...filters, flow: value });
          }
        }}
      >
        <SelectItem value="export">Exportação</SelectItem>
        <SelectItem value="import">Importação</SelectItem>
      </FilterSelect>
      <FilterSelect
        id="overview-start-year"
        label="Ano inicial"
        value={String(filters.startYear)}
        items={[2021, 2022, 2023, 2024, 2025].map((year) => ({
          value: String(year),
          label: String(year),
        }))}
        onValueChange={(value) => {
          if (value !== null) {
            onChange({ ...filters, startYear: Number(value) });
          }
        }}
      >
        {[2021, 2022, 2023, 2024, 2025].map((year) => (
          <SelectItem key={year} value={String(year)}>
            {year}
          </SelectItem>
        ))}
      </FilterSelect>
      <FilterSelect
        id="overview-end-year"
        label="Ano final"
        value={String(filters.endYear)}
        items={[2021, 2022, 2023, 2024, 2025].map((year) => ({
          value: String(year),
          label: String(year),
        }))}
        onValueChange={(value) => {
          if (value !== null) {
            onChange({ ...filters, endYear: Number(value) });
          }
        }}
      >
        {[2021, 2022, 2023, 2024, 2025].map((year) => (
          <SelectItem key={year} value={String(year)}>
            {year}
          </SelectItem>
        ))}
      </FilterSelect>
      <FilterSelect
        id="overview-state"
        label="UF"
        value={filters.state ?? "all"}
        items={[
          { value: "all", label: "Todas" },
          ...states.map((state) => ({ value: state, label: state })),
        ]}
        onValueChange={(value) =>
          onChange({
            ...filters,
            state: value === "all" ? undefined : (value ?? undefined),
          })
        }
      >
        <SelectItem value="all">Todas</SelectItem>
        {states.map((state) => (
          <SelectItem key={state} value={state}>
            {state}
          </SelectItem>
        ))}
      </FilterSelect>
      <FilterSelect
        id="overview-sector"
        label="Setor"
        value={filters.sectorId ?? "all"}
        className="w-64"
        items={[
          { value: "all", label: "Todos os setores" },
          ...sectorCatalog.map((sector) => ({
            value: sector.id,
            label: sector.nome,
          })),
        ]}
        onValueChange={(value) =>
          onChange({
            ...filters,
            sectorId: value === "all" ? undefined : (value ?? undefined),
          })
        }
      >
        <SelectItem value="all">Todos os setores</SelectItem>
        {sectorCatalog.map((sector) => (
          <SelectItem key={sector.id} value={sector.id}>
            {sector.nome}
          </SelectItem>
        ))}
      </FilterSelect>
      <button
        type="button"
        onClick={reset}
        className="flex h-11 items-center gap-2 rounded-md border border-[#cbd8d0] px-3 text-sm font-medium text-[#52655e] transition-colors hover:border-[#8da99a] hover:bg-[#f4f7f5] hover:text-[#203c33] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2e7058]"
        title="Limpar filtros"
      >
        <RotateCcw className="size-4" aria-hidden="true" />
        Limpar
      </button>
    </div>
  );
}
