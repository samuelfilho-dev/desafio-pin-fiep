import { Client } from "pg";

/**
 * Chaves dos advisory locks. Impedem duas execuções simultâneas do mesmo script
 * (RFC 0004). Valores arbitrários, mas fixos e distintos.
 */
export const LOCK_MIGRATE = 7_201_001;
export const LOCK_SEED = 7_201_002;

/** Erro de uso esperado (configuração, dados inválidos): mensagem limpa, sem stack trace. */
export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserError";
  }
}

export function requireDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new UserError(
      "DATABASE_URL não definida. Copie .env.example para .env e rode o script com " +
        "`npm run db:migrate` / `npm run db:seed` (que carregam o .env).",
    );
  }
  return url;
}

export async function connect(): Promise<Client> {
  const client = new Client({ connectionString: requireDatabaseUrl() });
  try {
    await client.connect();
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new UserError(
      `Não foi possível conectar ao banco (${reason}). ` +
        "O banco está no ar? Rode `docker compose up -d --wait` e tente de novo.",
    );
  }
  return client;
}

/** Executa a função principal de um script com tratamento uniforme de erro e código de saída. */
export async function runScript(name: string, main: () => Promise<void>): Promise<void> {
  try {
    await main();
  } catch (err) {
    if (err instanceof UserError) {
      console.error(`\n[${name}] ERRO: ${err.message}`);
    } else {
      console.error(`\n[${name}] Falha inesperada:`, err);
    }
    process.exitCode = 1;
  }
}