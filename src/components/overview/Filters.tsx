"use client";

import type { OverviewFilters } from "@/hooks/useOverview";
import { RotateCcw } from "lucide-react";

interface FiltersProps {
  filters: OverviewFilters;
  onChange: (filters: OverviewFilters) => void;
}

const states = ["", "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"];

export function Filters({ filters, onChange }: FiltersProps) {
  const reset = () => onChange({ flow: "export", startYear: 2023, endYear: 2025 });
  const selectClass = "h-10 rounded-lg border border-border bg-card px-3 text-sm text-foreground outline-none focus:border-primary";

  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
        Fluxo
        <select className={selectClass} value={filters.flow} onChange={(event) => onChange({ ...filters, flow: event.target.value as "export" | "import" })}>
          <option value="export">Exportação</option>
          <option value="import">Importação</option>
        </select>
      </label>
      <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
        Ano inicial
        <select className={selectClass} value={filters.startYear} onChange={(event) => onChange({ ...filters, startYear: Number(event.target.value) })}>
          {[2021, 2022, 2023, 2024, 2025].map((year) => <option key={year} value={year}>{year}</option>)}
        </select>
      </label>
      <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
        Ano final
        <select className={selectClass} value={filters.endYear} onChange={(event) => onChange({ ...filters, endYear: Number(event.target.value) })}>
          {[2021, 2022, 2023, 2024, 2025].map((year) => <option key={year} value={year}>{year}</option>)}
        </select>
      </label>
      <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
        UF
        <select className={selectClass} value={filters.state ?? ""} onChange={(event) => onChange({ ...filters, state: event.target.value || undefined })}>
          <option value="">Todas</option>
          {states.filter(Boolean).map((state) => <option key={state} value={state}>{state}</option>)}
        </select>
      </label>
      {filters.sectorId && (
        <button type="button" onClick={() => onChange({ ...filters, sectorId: undefined })} className="h-10 rounded-lg border border-primary/30 bg-primary/5 px-3 text-sm font-medium text-primary">
          Setor {filters.sectorId} selecionado ×
        </button>
      )}
      <button type="button" onClick={reset} className="grid size-10 place-items-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-muted" title="Limpar filtros" aria-label="Limpar filtros">
        <RotateCcw className="size-4" />
      </button>
    </div>
  );
}