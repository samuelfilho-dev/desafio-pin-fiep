"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import type { SupplyChainResponse } from "@/types/api";
import { formatPercent } from "@/lib/format";

interface SectorPanelProps {
  node: SupplyChainResponse["nodes"][number];
  intensity?: number;
  onClose: () => void;
}

const levelLabel = {
  "-1": "Montante (fornecedor)",
  "0": "Setor da empresa",
  "1": "Jusante (comprador)",
} as const;

export function SectorPanel({ node, intensity, onClose }: SectorPanelProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <aside
      aria-label={`Detalhes do setor ${node.name}`}
      className="fixed inset-y-0 right-0 z-30 w-full max-w-sm border-l border-border bg-card p-6 shadow-2xl"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.15em] text-primary">Detalhe do setor</p>
          <h2 className="mt-2 text-xl font-bold">{node.name}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{node.sectorId}</p>
        </div>
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          className="grid size-9 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
          aria-label="Fechar detalhes do setor"
        >
          <X className="size-4" />
        </button>
      </div>

      <dl className="mt-8 divide-y divide-border rounded-xl border border-border">
        <div className="px-4 py-3">
          <dt className="text-xs text-muted-foreground">Posição na cadeia</dt>
          <dd className="mt-1 text-sm font-semibold">{levelLabel[node.level]}</dd>
        </div>
        <div className="px-4 py-3">
          <dt className="text-xs text-muted-foreground">Intensidade da relação</dt>
          <dd className="mt-1 text-sm font-semibold">
            {node.level === 0 || intensity === undefined
              ? "Não se aplica"
              : `${formatPercent(intensity * 100)} (${intensity.toFixed(2)})`}
          </dd>
        </div>
        <div className="px-4 py-3">
          <dt className="text-xs text-muted-foreground">Empresas neste setor</dt>
          <dd className="mt-1 text-sm font-semibold">{node.companyCount.toLocaleString("pt-BR")}</dd>
        </div>
      </dl>
      <p className="mt-5 text-xs leading-relaxed text-muted-foreground">
        A intensidade representa a força da relação entre setores; não corresponde ao volume de comércio.
      </p>
    </aside>
  );
}
