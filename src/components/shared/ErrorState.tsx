import type { ApiError } from "@/types/api";

export function ErrorState({
  error,
  onRetry,
  title = "Não foi possível carregar a visão geral",
}: {
  error: ApiError;
  onRetry: () => void;
  title?: string;
}) {
  return (
    <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6" role="alert">
      <h2 className="font-semibold text-destructive">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{error.message}</p>
      <button type="button" onClick={onRetry} className="mt-4 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground">
        Tentar novamente
      </button>
    </div>
  );
}