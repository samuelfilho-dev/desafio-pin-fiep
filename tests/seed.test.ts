import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  closeTestDatabase,
  initializeTestDatabase,
  resetDatabase,
  testPool,
} from "./setup";

const execFileAsync = promisify(execFile);

beforeAll(initializeTestDatabase);
afterAll(closeTestDatabase);

describe("seed idempotente", () => {
  it("carrega os JSON reais duas vezes sem duplicar", async () => {
    await resetDatabase();
    const tsxCli = path.resolve(process.cwd(), "node_modules/tsx/dist/cli.mjs");
    const env = {
      ...process.env,
      DATABASE_URL: process.env.TEST_DATABASE_URL,
    };

    await execFileAsync(process.execPath, [tsxCli, "scripts/seed.ts"], {
      cwd: process.cwd(),
      env,
      timeout: 120_000,
    });
    const first = await testPool.query(
      `SELECT
         (SELECT COUNT(*)::int FROM sectors) AS sectors,
         (SELECT COUNT(*)::int FROM companies) AS companies,
         (SELECT COUNT(*)::int FROM foreign_trade) AS trade,
         (SELECT COUNT(*)::int FROM supply_chain) AS chain`,
    );

    await execFileAsync(process.execPath, [tsxCli, "scripts/seed.ts"], {
      cwd: process.cwd(),
      env,
      timeout: 120_000,
    });
    const second = await testPool.query(
      `SELECT
         (SELECT COUNT(*)::int FROM sectors) AS sectors,
         (SELECT COUNT(*)::int FROM companies) AS companies,
         (SELECT COUNT(*)::int FROM foreign_trade) AS trade,
         (SELECT COUNT(*)::int FROM supply_chain) AS chain`,
    );

    expect(second.rows[0]).toEqual(first.rows[0]);
    expect(second.rows[0]).toMatchObject({
      sectors: 25,
      companies: 400,
      trade: 34059,
      chain: 80,
    });
  }, 300_000);
});
