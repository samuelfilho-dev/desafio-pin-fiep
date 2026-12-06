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
  const selectClass = "h-11 min-w-32 rounded-md border border-[#cbd8d0] bg-white px-3 text-sm text-[#203c33] outline-none transition-colors hover:border-[#8da99a] focus-visible:border-[#2e7058] focus-visible:ring-2 focus-visible:ring-[#2e7058]/20";

  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className="grid gap-1.5 text-xs font-semibold text-[#52655e]">
        Fluxo
        <select className={selectClass} value={filters.flow} onChange={(event) => onChange({ ...filters, flow: event.target.value as "export" | "import" })}>
          <option value="export">Exportação</option>
          <option value="import">Importação</option>
        </select>
      </label>
      <label className="grid gap-1.5 text-xs font-semibold text-[#52655e]">
        Ano inicial
        <select className={selectClass} value={filters.startYear} onChange={(event) => onChange({ ...filters, startYear: Number(event.target.value) })}>
          {[2021, 2022, 2023, 2024, 2025].map((year) => <option key={year} value={year}>{year}</option>)}
        </select>
      </label>
      <label className="grid gap-1.5 text-xs font-semibold text-[#52655e]">
        Ano final
        <select className={selectClass} value={filters.endYear} onChange={(event) => onChange({ ...filters, endYear: Number(event.target.value) })}>
          {[2021, 2022, 2023, 2024, 2025].map((year) => <option key={year} value={year}>{year}</option>)}
        </select>
      </label>
      <label className="grid gap-1.5 text-xs font-semibold text-[#52655e]">
        UF
        <select className={selectClass} value={filters.state ?? ""} onChange={(event) => onChange({ ...filters, state: event.target.value || undefined })}>
          <option value="">Todas</option>
          {states.filter(Boolean).map((state) => <option key={state} value={state}>{state}</option>)}
        </select>
      </label>
      {filters.sectorId && (
        <button type="button" onClick={() => onChange({ ...filters, sectorId: undefined })} className="h-11 rounded-md border border-[#9ab9a8] bg-[#edf5ef] px-3 text-sm font-medium text-[#245944] transition-colors hover:bg-[#e1eee5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2e7058]">
          Setor {filters.sectorId} selecionado ×
        </button>
      )}
      <button type="button" onClick={reset} className="flex h-11 items-center gap-2 rounded-md border border-[#cbd8d0] px-3 text-sm font-medium text-[#52655e] transition-colors hover:border-[#8da99a] hover:bg-[#f4f7f5] hover:text-[#203c33] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2e7058]" title="Limpar filtros">
        <RotateCcw className="size-4" aria-hidden="true" />
        Limpar
      </button>
    </div>
  );
}