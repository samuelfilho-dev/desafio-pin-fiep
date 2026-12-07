import { Network } from "lucide-react";
import { Card } from "@/components/shared/Card";
import type { SupplyChainResponse } from "@/types/api";

export function CompanySummary({
  company,
  nodes,
}: Pick<SupplyChainResponse, "company" | "nodes">) {
  const suppliers = nodes.filter((node) => node.level === -1).length;
  const buyers = nodes.filter((node) => node.level === 1).length;

  return (
    <Card className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 sm:py-4">
      <div className="flex min-w-0 items-center gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand">
          <Network className="size-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h2 className="truncate font-semibold">{company.legalName}</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {company.cnpj} · Setor {company.sectorId}
          </p>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        {suppliers} fornecedores · {buyers} compradores
      </p>
    </Card>
  );
}
