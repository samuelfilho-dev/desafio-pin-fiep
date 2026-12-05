export function Loading() {
  return (
    <div className="grid gap-4" role="status" aria-label="Carregando dados">
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <div key={item} className="h-28 animate-pulse rounded-xl border border-border bg-muted/50" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <div className="h-96 animate-pulse rounded-xl border border-border bg-muted/50" />
        <div className="h-96 animate-pulse rounded-xl border border-border bg-muted/50" />
      </div>
    </div>
  );
}