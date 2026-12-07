"use client";

import { useCallback, useState } from "react";
import { AppHeader } from "@/components/shared/AppHeader";
import { Card } from "@/components/shared/Card";
import { EmptyState } from "@/components/shared/EmptyState";
import { ErrorState } from "@/components/shared/ErrorState";
import { CompanySelect } from "@/components/supply-chain/CompanySelect";
import { CompanySummary } from "@/components/supply-chain/CompanySummary";
import { SectorPanel } from "@/components/supply-chain/SectorPanel";
import { SupplyChainGraph } from "@/components/supply-chain/SupplyChainGraph";
import { useSupplyChain } from "@/hooks/useSupplyChain";
import type { SupplyChainResponse } from "@/types/api";

function findEdgeForNode(
  edges: SupplyChainResponse["edges"],
  node: SupplyChainResponse["nodes"][number],
) {
  switch (node.level) {
    case -1:
      return edges.find((edge) => edge.source === node.sectorId);
    case 1:
      return edges.find((edge) => edge.target === node.sectorId);
    default:
      return undefined;
  }
}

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
  const loading = loadingCompanies || loadingChain;

  const selectedNode = data?.nodes.find(
    (node) => `${node.level}:${node.sectorId}` === selectedNodeId,
  );
  const selectedEdge =
    selectedNode && data
      ? findEdgeForNode(data.edges, selectedNode)
      : undefined;

  const selectCompany = (cnpj: string) => {
    setSelectedNodeId(null);
    setSelectedCnpj(cnpj);
  };
  const closePanel = useCallback(() => setSelectedNodeId(null), []);

  const renderContent = () => {
    if (error) {
      return (
        <ErrorState
          error={error}
          onRetry={reload}
          title="Não foi possível carregar a cadeia produtiva"
        />
      );
    }
    if (loading && !data) {
      return (
        <Card
          className="h-140 animate-pulse border-border bg-card"
          role="status"
          aria-label="Carregando cadeia produtiva"
        />
      );
    }
    if (companies.length === 0) {
      return <EmptyState message="Nenhuma empresa está cadastrada na base." />;
    }

    if (!selectedCnpj) {
      return <EmptyState message="Selecione uma empresa para visualizar a cadeia produtiva." />;
    }
    
    if (!data) return null;

    return (
      <div className="grid gap-4" aria-busy={loading}>
        <CompanySummary company={data.company} nodes={data.nodes} />
        <Card className="sm:p-6">
          <SupplyChainGraph
            data={data}
            selectedNodeId={selectedNodeId}
            onSelectNode={setSelectedNodeId}
          />
        </Card>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-surface text-foreground">
      <AppHeader />

      <main className="mx-auto max-w-340 px-5 py-8 sm:px-8 sm:py-10">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-5">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-brand sm:text-4xl">
              Cadeia produtiva
            </h1>
            <p className="mt-2 text-sm leading-6 text-ink-subtle sm:text-base">
              Explore os setores fornecedores e compradores de cada empresa.
            </p>
          </div>
          <CompanySelect
            companies={companies}
            selectedCnpj={selectedCnpj}
            onChange={selectCompany}
            loading={loadingCompanies}
          />
        </div>

        {loading && data && (
          <p
            role="status"
            className="mb-3 text-right text-xs font-medium text-ink-subtle"
          >
            Atualizando a cadeia produtiva…
          </p>
        )}

        {renderContent()}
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
