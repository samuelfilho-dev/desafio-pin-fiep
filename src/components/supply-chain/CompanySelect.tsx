"use client";

import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import type { CompanyListItem } from "@/types/api";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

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
  const selectedCompany = companies.find(
    (company) => company.cnpj === selectedCnpj,
  );
  const companiesForSelect =
    selectedCompany &&
    !selectableCompanies.some((company) => company.cnpj === selectedCnpj)
      ? [selectedCompany, ...selectableCompanies]
      : selectableCompanies;
  const companyOptions = companiesForSelect.map((company) => ({
    value: company.cnpj,
    label: `${company.legalName} · ${company.state} · ${company.cnpj}`,
  }));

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
      <div className="grid gap-1.5 text-xs font-medium text-muted-foreground">
        <label htmlFor="company-select">Selecione uma empresa</label>
        <span className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 z-10 size-4 -translate-y-1/2"
            aria-hidden="true"
          />
          <Select
            items={companyOptions}
            value={selectedCnpj || null}
            onValueChange={(value) => {
              if (typeof value === "string") onChange(value);
            }}
            disabled={loading || companies.length === 0}
          >
            <SelectTrigger
              id="company-select"
              className="h-11 w-full rounded-lg border border-border bg-card pl-10 pr-3 text-sm text-foreground data-[size=default]:h-11 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 disabled:opacity-60"
            >
              <SelectValue
                placeholder={
                  companies.length === 0
                    ? "Nenhuma empresa disponível"
                    : "Selecione uma empresa"
                }
              />
            </SelectTrigger>
            <SelectContent align="start">
              {companiesForSelect.map((company) => (
                <SelectItem key={company.cnpj} value={company.cnpj}>
                  {company.legalName} · {company.state} · {company.cnpj}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </span>
      </div>
    </div>
  );
}
