import type { ApiError } from "@/types/api";

export const API_PATHS = {
  overview: "/api/overview",
  supplyChain: "/api/supply-chain",
  companies: "/api/companies",
} as const;

export const requestError: ApiError = {
  code: "INTERNAL_ERROR",
  message: "Não foi possível conectar ao serviço. Tente novamente.",
  details: [],
};

function isApiError(value: unknown): value is ApiError {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as ApiError).code === "string" &&
    typeof (value as ApiError).message === "string"
  );
}

async function readError(response: Response): Promise<ApiError> {
  const body: unknown = await response.json().catch(() => null);
  return isApiError(body) ? body : requestError;
}

export async function fetchJson<T>(
  url: string,
  signal?: AbortSignal,
): Promise<T> {
  try {
    const response = await fetch(url, { signal, cache: "no-store" });
    if (!response.ok) throw await readError(response);
    return (await response.json()) as T;
  } catch (cause) {
    if (signal?.aborted) throw cause;
    throw isApiError(cause) ? cause : requestError;
  }
}
