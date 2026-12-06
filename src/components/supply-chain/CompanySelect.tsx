"use client";

import { Combobox } from "@base-ui/react/combobox";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { useId } from "react";
import type { CompanyListItem } from "@/types/api";

const LOCALE = "pt-BR";

const styles = {
  root: "grid w-full max-w-xl gap-2",
  label: "text-xs font-medium text-muted-foreground",
  inputGroup:
    "relative flex h-11 w-full items-center rounded-lg border border-border bg-card transition-colors focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20",
  searchIcon:
    "pointer-events-none absolute left-3 size-4 text-muted-foreground",
  input:
    "h-full min-w-0 flex-1 bg-transparent pl-10 pr-1 text-sm text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-60",
  trigger:
    "grid size-11 shrink-0 place-items-center rounded-r-lg text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary disabled:cursor-not-allowed",
  clear:
    "grid size-11 shrink-0 place-items-center text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary disabled:cursor-not-allowed",
  positioner: "z-50 outline-none",
  popup:
    "w-[var(--anchor-width)] overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-md",
  empty: "px-3 py-2.5 text-sm text-muted-foreground",
  list: "max-h-72 overflow-y-auto p-1",
  item: "relative flex min-h-10 w-full cursor-default items-center gap-2 rounded-md py-2 pl-2 pr-8 text-sm outline-none data-highlighted:bg-accent data-highlighted:text-accent-foreground",
  itemIndicator: "absolute right-2 grid size-4 place-items-center",
};

const getCompanyLabel = ({ legalName, state, cnpj }: CompanyListItem) =>
  `${legalName} · ${state} · ${cnpj}`;

function matchesCompany(
  company: CompanyListItem,
  query: string,
  selectedLabel: string,
) {
  const search = query.trim().toLocaleLowerCase(LOCALE);
  if (!search || search === selectedLabel) return true;

  const { legalName, cnpj, state, sectorId } = company;

  return `${legalName} ${cnpj} ${state} ${sectorId}`
    .toLocaleLowerCase(LOCALE)
    .includes(search);
}

function CompanyOption({ company }: { company: CompanyListItem }) {
  return (
    <Combobox.Item value={company} className={styles.item}>
      <span className="min-w-0 flex-1 truncate">
        {getCompanyLabel(company)}
      </span>
      <Combobox.ItemIndicator className={styles.itemIndicator}>
        <Check className="size-4" aria-hidden="true" />
      </Combobox.ItemIndicator>
    </Combobox.Item>
  );
}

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
  const id = useId();

  const isEmpty = companies.length === 0;
  const selectedCompany =
    companies.find((company) => company.cnpj === selectedCnpj) ?? null;
  const selectedLabel = selectedCompany
    ? getCompanyLabel(selectedCompany).toLocaleLowerCase(LOCALE)
    : "";

  return (
    <div className={styles.root}>
      <label htmlFor={id} className={styles.label}>
        Buscar empresa por nome, CNPJ, UF ou setor
      </label>

      <Combobox.Root
        items={companies}
        value={selectedCompany}
        onValueChange={(company) => onChange(company?.cnpj ?? "")}
        itemToStringLabel={getCompanyLabel}
        isItemEqualToValue={(item, value) => item.cnpj === value.cnpj}
        filter={(company, query) =>
          matchesCompany(company, query, selectedLabel)
        }
        disabled={loading || isEmpty}
      >
        <Combobox.InputGroup className={styles.inputGroup}>
          <Search className={styles.searchIcon} aria-hidden="true" />
          <Combobox.Input
            id={id}
            placeholder={
              isEmpty
                ? "Nenhuma empresa disponível"
                : "Ex.: Indústria, PR ou S07"
            }
            className={styles.input}
          />
          <Combobox.Clear
            aria-label="Limpar empresa selecionada"
            className={styles.clear}
          >
            <X className="size-4" aria-hidden="true" />
          </Combobox.Clear>
          <Combobox.Trigger
            aria-label="Mostrar empresas"
            className={styles.trigger}
          >
            <ChevronDown className="size-4" aria-hidden="true" />
          </Combobox.Trigger>
        </Combobox.InputGroup>

        <Combobox.Portal>
          <Combobox.Positioner className={styles.positioner} sideOffset={4}>
            <Combobox.Popup className={styles.popup}>
              <Combobox.Empty>
                <p className={styles.empty}>Nenhuma empresa encontrada.</p>
              </Combobox.Empty>
              <Combobox.List className={styles.list}>
                {(company: CompanyListItem) => (
                  <CompanyOption key={company.cnpj} company={company} />
                )}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    </div>
  );
}
