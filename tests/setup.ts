import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { Pool } from "pg";
import { createHash } from "node:crypto";
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

const developmentDatabaseUrl = process.env.DATABASE_URL;
const testDatabaseUrl = process.env.TEST_DATABASE_URL;

if (testDatabaseUrl) {
  process.env.DATABASE_URL = testDatabaseUrl;
}

export function requireTestDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL;

  if (!url) {
    throw new Error(
      "TEST_DATABASE_URL não está definida. Inicie o db-test e configure o banco de teste.",
    );
  }

  let parsed: URL;

  try {
    parsed = new URL(url);
  } catch {
    throw new Error("TEST_DATABASE_URL não é uma URL válida.");
  }

  const databaseName = parsed.pathname.replace(/^\/|\/$/g, "");
  if (!databaseName.endsWith("_test")) {
    throw new Error(
      "TEST_DATABASE_URL deve apontar para um banco cujo nome termina em _test.",
    );
  }

  if (developmentDatabaseUrl && developmentDatabaseUrl === url) {
    throw new Error(
      "TEST_DATABASE_URL não pode ser igual ao banco de desenvolvimento.",
    );
  }

  return url;
}

export const testPool = new Pool({
  connectionString: testDatabaseUrl,
});

export async function initializeTestDatabase(): Promise<void> {
  const url = requireTestDatabaseUrl();
  process.env.DATABASE_URL = url;
  const client = await testPool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename TEXT PRIMARY KEY,
        checksum TEXT NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);

    const migrationsDir = path.resolve(process.cwd(), "db/migrations");
    const names = (await readdir(migrationsDir))
      .filter((name) => name.endsWith(".sql"))
      .sort();
    for (const filename of names) {
      const sql = await readFile(path.join(migrationsDir, filename), "utf8");
      const checksum = createHash("sha256").update(sql).digest("hex");
      const applied = await client.query(
        "SELECT checksum FROM schema_migrations WHERE filename = $1",
        [filename],
      );
      if (applied.rowCount === 1) {
        if (applied.rows[0].checksum !== checksum) {
          throw new Error(`Migration alterada após ser aplicada: ${filename}`);
        }
        continue;
      }
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query(
          "INSERT INTO schema_migrations (filename, checksum) VALUES ($1, $2)",
          [filename, checksum],
        );
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }
  } finally {
    client.release();
  }
}

export async function resetDatabase(): Promise<void> {
  await testPool.query(
    "TRUNCATE foreign_trade, supply_chain, companies, sectors RESTART IDENTITY CASCADE",
  );
}

export async function closeTestDatabase(): Promise<void> {
  await testPool.end();
}
