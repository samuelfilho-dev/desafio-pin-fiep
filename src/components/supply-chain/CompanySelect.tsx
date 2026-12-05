"use client";

import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import type { CompanyListItem } from "@/types/api";

interface CompanySelectProps {
  companies: CompanyListItem[];
  selectedCnpj: string;
  onChange: (cnpj: string) => void;
  loading: boolean;
}

export function CompanySelect({
  companies,
  selectedCnpj,
  onChange,
  loading,
}: CompanySelectProps) {
  const [query, setQuery] = useState("");
  const filteredCompanies = useMemo(() => {
    const search = query.trim().toLocaleLowerCase("pt-BR");
    if (!search) return companies;
    return companies.filter((company) =>
      `${company.legalName} ${company.cnpj} ${company.state} ${company.sectorId}`
        .toLocaleLowerCase("pt-BR")
        .includes(search),
    );
  }, [companies, query]);
  const selectableCompanies =
    filteredCompanies.length > 0 ? filteredCompanies : companies;

  return (
    <div className="grid w-full max-w-xl gap-2">
      <label htmlFor="company-search" className="text-xs font-medium text-muted-foreground">
        Buscar empresa por nome, CNPJ, UF ou setor
      </label>
      <span className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2" aria-hidden="true" />
        <input
          id="company-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Ex.: Indústria, PR ou S07"
          className="h-10 w-full rounded-lg border border-border bg-card pl-10 pr-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
        />
      </span>
      {query.trim() && filteredCompanies.length === 0 && (
        <p className="text-xs text-muted-foreground" role="status">
          Nenhuma empresa corresponde à busca. A lista completa continua disponível.
        </p>
      )}
      <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
      Selecione uma empresa
      <span className="relative">
        <select
          value={selectedCnpj}
          onChange={(event) => onChange(event.target.value)}
          disabled={loading || companies.length === 0}
          className="h-11 w-full appearance-none rounded-lg border border-border bg-card pl-10 pr-3 text-sm text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
          aria-label="Selecionar empresa para visualizar a cadeia produtiva"
        >
          {selectableCompanies.length === 0 && <option value="">Nenhuma empresa disponível</option>}
          {selectableCompanies.map((company) => (
            <option key={company.cnpj} value={company.cnpj}>
              {company.legalName} · {company.state} · {company.cnpj}
            </option>
          ))}
        </select>
      </span>
      </label>
    </div>
  );
}
