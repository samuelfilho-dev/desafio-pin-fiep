export function EmptyState({ message = "Nenhum resultado encontrado para os filtros selecionados." }: { message?: string }) {
  return (
    <div className="rounded-xl border border-dashed border-border py-16 text-center">
      <p className="text-sm text-muted-foreground">{message}</p>
    </div>
  );
}