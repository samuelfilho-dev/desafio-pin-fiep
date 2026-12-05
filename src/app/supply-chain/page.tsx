"use client";

import Link from "next/link";
import { ArrowLeft, Network } from "lucide-react";
import { useState } from "react";
import { useCallback } from "react";
import { CompanySelect } from "@/components/supply-chain/CompanySelect";
import { SectorPanel } from "@/components/supply-chain/SectorPanel";
import { SupplyChainGraph } from "@/components/supply-chain/SupplyChainGraph";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { useSupplyChain } from "@/hooks/useSupplyChain";

export default function SupplyChainPage() {
  const {
    companies,
    selectedCnpj,
    setSelectedCnpj,
    data,
    error,
    loadingCompanies,
    loadingChain,
    reload,
  } = useSupplyChain();
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const selectedNode = data?.nodes.find(
    (node) => `${node.level}:${node.sectorId}` === selectedNodeId,
  );
  const selectedEdge = selectedNode
    ? data?.edges.find((edge) =>
        selectedNode.level === -1
          ? edge.source === selectedNode.sectorId
          : selectedNode.level === 1
            ? edge.target === selectedNode.sectorId
            : false,
      )
    : undefined;
  const closePanel = useCallback(() => setSelectedNodeId(null), []);

  return (
    <div className="min-h-screen bg-[#f7f9f8] text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <div className="grid size-9 place-items-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">PIN</div>
            <div>
              <p className="text-sm font-bold leading-tight">Plataforma de Inteligência</p>
              <p className="text-xs text-muted-foreground">Sistema Fiep</p>
            </div>
          </div>
          <Link href="/overview" className="flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
            <ArrowLeft className="size-4" />
            Visão geral
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-[1280px] px-6 py-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Análise de conexões</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight">Cadeia produtiva</h1>
            <p className="mt-1 text-sm text-muted-foreground">Explore os setores fornecedores e compradores de cada empresa.</p>
          </div>
          <CompanySelect
            companies={companies}
            selectedCnpj={selectedCnpj}
            onChange={(cnpj) => {
              setSelectedNodeId(null);
              setSelectedCnpj(cnpj);
            }}
            loading={loadingCompanies}
          />
        </div>

        {error ? (
          <ErrorState error={error} onRetry={reload} title="Não foi possível carregar a cadeia produtiva" />
        ) : loadingCompanies || loadingChain ? (
          <div className="h-[560px] animate-pulse rounded-xl border border-border bg-card" role="status" aria-label="Carregando cadeia produtiva" />
        ) : companies.length === 0 ? (
          <EmptyState message="Nenhuma empresa está cadastrada na base." />
        ) : data ? (
          <div className="grid gap-4">
            <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card px-5 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                  <Network className="size-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate font-semibold">{data.company.legalName}</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">{data.company.cnpj} · Setor {data.company.sectorId}</p>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">{data.nodes.filter((node) => node.level === -1).length} fornecedores · {data.nodes.filter((node) => node.level === 1).length} compradores</p>
            </section>
            <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
              <SupplyChainGraph
                data={data}
                selectedNodeId={selectedNodeId}
                onSelectNode={setSelectedNodeId}
              />
            </section>
          </div>
        ) : null}
      </main>

      {selectedNode && data && (
        <SectorPanel
          node={selectedNode}
          intensity={selectedEdge?.intensity}
          onClose={closePanel}
        />
      )}
    </div>
  );
}
