"use client";

import Link from "next/link";
import { Network } from "lucide-react";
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
    <div className="min-h-screen bg-[#f1f5f2] text-foreground">
      <header className="border-b border-[#31554b] bg-[#173d34] text-white">
        <div className="mx-auto flex min-h-20 max-w-[1360px] flex-wrap items-center justify-between gap-4 px-5 py-3 sm:px-8">
          <Link
            href="/overview"
            className="flex min-h-11 items-center gap-3 rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
          >
            <span className="grid size-10 place-items-center rounded-md bg-[#d7e9dd] text-sm font-extrabold tracking-tight text-[#173d34]">
              PIN
            </span>
            <span>
              <span className="block text-sm font-semibold leading-tight">
                Plataforma de Inteligência
              </span>
              <span className="mt-1 block text-xs text-[#c2d5cb]">
                Sistema Fiep
              </span>
            </span>
          </Link>
          <nav
            aria-label="Navegação principal"
            className="flex items-center gap-1"
          >
            <Link
              href="/overview"
              className="flex min-h-11 items-center rounded-md px-4 text-sm font-medium text-[#d3e1da] transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Visão geral
            </Link>
            <Link
              href="/supply-chain"
              aria-current="page"
              className="flex min-h-11 items-center gap-2 rounded-md border border-white/20 bg-white/10 px-4 text-sm font-medium text-white transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <Network className="size-4" aria-hidden="true" />
              Cadeia produtiva
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-340 px-5 py-8 sm:px-8 sm:py-10">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-5">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-[#173d34] sm:text-4xl">
              Cadeia produtiva
            </h1>
            <p className="mt-2 text-sm leading-6 text-[#52655e] sm:text-base">
              Explore os setores fornecedores e compradores de cada empresa.
            </p>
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

        {(loadingCompanies || loadingChain) && data && (
          <p
            role="status"
            className="mb-3 text-right text-xs font-medium text-[#52655e]"
          >
            Atualizando a cadeia produtiva…
          </p>
        )}

        {error ? (
          <ErrorState
            error={error}
            onRetry={reload}
            title="Não foi possível carregar a cadeia produtiva"
          />
        ) : (loadingCompanies || loadingChain) && !data ? (
          <div
            className="h-[560px] animate-pulse rounded-xl border border-border bg-card"
            role="status"
            aria-label="Carregando cadeia produtiva"
          />
        ) : companies.length === 0 ? (
          <EmptyState message="Nenhuma empresa está cadastrada na base." />
        ) : !selectedCnpj ? (
          <EmptyState message="Selecione uma empresa para visualizar a cadeia produtiva." />
        ) : data ? (
          <div
            className="grid gap-4"
            aria-busy={loadingCompanies || loadingChain}
          >
            <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#d8e2dc] bg-white px-5 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#e7f1e9] text-[#276244]">
                  <Network className="size-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate font-semibold">
                    {data.company.legalName}
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {data.company.cnpj} · Setor {data.company.sectorId}
                  </p>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                {data.nodes.filter((node) => node.level === -1).length}{" "}
                fornecedores ·{" "}
                {data.nodes.filter((node) => node.level === 1).length}{" "}
                compradores
              </p>
            </section>
            <section className="rounded-xl border border-[#d8e2dc] bg-white p-4 sm:p-6">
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
