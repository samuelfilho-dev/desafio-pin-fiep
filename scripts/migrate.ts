/**
 * Aplica as migrations de db/migrations/*.sql (RFC 0004).
 *
 * - Ordem alfabética dos arquivos (001_..., 002_...).
 * - Cada arquivo roda em uma transação e é registrado em schema_migrations.
 * - Arquivos já aplicados são ignorados (idempotente).
 * - Se um arquivo já aplicado tiver o checksum (SHA-256) alterado, o script falha:
 *   para mudar o esquema, crie uma nova migration.
 * - Um advisory lock impede duas execuções simultâneas.
 */
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Client } from "pg";
import { LOCK_MIGRATE, UserError, connect, runScript } from "@/lib/connection";

const MIGRATIONS_DIR = path.resolve(
  process.cwd(),
  process.env.MIGRATIONS_DIR ?? "db/migrations",
);

interface MigrationFile {
  filename: string;
  sql: string;
  checksum: string;
}

async function readMigrations(): Promise<MigrationFile[]> {
  let names: string[];

  try {
    names = await readdir(MIGRATIONS_DIR);
  } catch {
    throw new UserError(
      `Pasta de migrations não encontrada: ${MIGRATIONS_DIR}`,
    );
  }

  const files = names.filter((n) => n.endsWith(".sql")).sort();

  if (files.length === 0) {
    throw new UserError(`Nenhum arquivo .sql em ${MIGRATIONS_DIR}`);
  }

  return Promise.all(
    files.map(async (filename) => {
      const sql = await readFile(path.join(MIGRATIONS_DIR, filename), "utf8");
      const checksum = createHash("sha256").update(sql).digest("hex");
      return { filename, sql, checksum };
    }),
  );
}

async function applyMigration(client: Client, m: MigrationFile): Promise<void> {
  try {
    await client.query("BEGIN");
    await client.query(m.sql);

    await client.query(
      "INSERT INTO schema_migrations (filename, checksum) VALUES ($1, $2)",
      [m.filename, m.checksum],
    );
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    const reason = err instanceof Error ? err.message : String(err);
    throw new UserError(`Falha ao aplicar ${m.filename}: ${reason}.`);
  }
}

async function main(): Promise<void> {
  const started = Date.now();
  const migrations = await readMigrations();
  const client = await connect();

  try {
    await client.query("SELECT pg_advisory_lock($1)", [LOCK_MIGRATE]);

    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename   TEXT        PRIMARY KEY,
        checksum   TEXT        NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);

    const { rows } = await client.query<{ filename: string; checksum: string }>(
      "SELECT filename, checksum FROM schema_migrations",
    );
    const applied = new Map(rows.map((r) => [r.filename, r.checksum]));

    // Falha antes de aplicar qualquer coisa se alguma migration já aplicada foi editada.
    for (const m of migrations) {
      const previous = applied.get(m.filename);
      if (previous !== undefined && previous !== m.checksum) {
        throw new UserError(
          `A migration ${m.filename} já foi aplicada e o conteúdo mudou (checksum diferente). ` +
            "Não edite migrations aplicadas: crie uma nova (por exemplo, 003_...sql). " +
            "Em desenvolvimento, para recomeçar do zero: `docker compose down -v`.",
        );
      }
    }

    let appliedNow = 0;
    for (const m of migrations) {
      if (applied.has(m.filename)) {
        console.log(`[migrate] já aplicada: ${m.filename}`);
        continue;
      }
      console.log(`[migrate] aplicando:   ${m.filename}`);
      await applyMigration(client, m);
      appliedNow += 1;
    }

    const seconds = ((Date.now() - started) / 1000).toFixed(1);
    console.log(
      appliedNow === 0
        ? `[migrate] esquema já está atualizado (${seconds}s).`
        : `[migrate] ${appliedNow} migration(s) aplicada(s) (${seconds}s).`,
    );
  } finally {
    await client
      .query("SELECT pg_advisory_unlock($1)", [LOCK_MIGRATE])
      .catch(() => undefined);
    await client.end();
  }
}

void runScript("migrate", main);
