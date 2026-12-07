import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Client } from "pg";
import { LOCK_MIGRATE, UserError, connect, runScript } from "@/lib/connection";

const MIGRATIONS_DIR = path.resolve(
  process.cwd(),
  process.env.MIGRATIONS_DIR ?? "db/migrations",
);

interface MigrationChecksum {
  filename: string;
  checksum: string;
}

interface MigrationFile extends MigrationChecksum {
  sql: string;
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

  const files = names.filter((name) => name.endsWith(".sql")).sort();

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

async function applyMigration(
  client: Client,
  { filename, sql, checksum }: MigrationFile,
): Promise<void> {
  try {
    await client.query("BEGIN");
    await client.query(sql);

    await client.query(
      "INSERT INTO schema_migrations (filename, checksum) VALUES ($1, $2)",
      [filename, checksum],
    );
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    const reason = err instanceof Error ? err.message : String(err);
    throw new UserError(`Falha ao aplicar ${filename}: ${reason}.`);
  }
}

function verifyChecksums(
  migrations: MigrationFile[],
  applied: Map<string, string>,
): void {
  for (const { filename, checksum } of migrations) {
    const previous = applied.get(filename);

    if (previous !== undefined && previous !== checksum) {
      throw new UserError(
        `A migração ${filename} foi alterada depois de ser aplicada. ` +
          "Restaure o arquivo original e crie uma nova migração para suas alterações.",
      );
    }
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

    const { rows } = await client.query<MigrationChecksum>(
      "SELECT filename, checksum FROM schema_migrations",
    );
    const applied = new Map(
      rows.map(({ filename, checksum }) => [filename, checksum]),
    );
    verifyChecksums(migrations, applied);

    let appliedNow = 0;
    for (const migration of migrations) {
      if (applied.has(migration.filename)) {
        console.log(`[migrate] já aplicada: ${migration.filename}`);
        continue;
      }
      console.log(`[migrate] aplicando:   ${migration.filename}`);
      await applyMigration(client, migration);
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
