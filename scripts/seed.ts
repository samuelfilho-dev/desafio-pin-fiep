import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Client } from "pg";
import type { ZodType } from "zod";
import { LOCK_SEED, UserError, connect, runScript } from "@/lib/connection";
import {
  FILES,
  chainSchema,
  companySchema,
  sectorSchema,
  tradeSchema,
  type Chain,
  type Company,
  type Sector,
  type Trade,
} from "@/lib/schemas";

const DATA_DIR = path.resolve(process.cwd(), process.env.DATA_DIR ?? "data");
const BATCH_SIZE = 5_000;
const MAX_SAMPLES = 5;

interface Dataset {
  sectors: Sector[];
  companies: Company[];
  trade: Trade[];
  chain: Chain[];
}

class Problems {
  private readonly byCategory = new Map<
    string,
    { count: number; samples: string[] }
  >();

  add(category: string, message: string): void {
    const entry = this.byCategory.get(category) ?? { count: 0, samples: [] };
    entry.count += 1;
    if (entry.samples.length < MAX_SAMPLES) entry.samples.push(message);
    this.byCategory.set(category, entry);
  }

  get isEmpty(): boolean {
    return this.byCategory.size === 0;
  }

  format(): string {
    const lines: string[] = [];
    for (const [category, { count, samples }] of this.byCategory) {
      lines.push(`  - ${category}: ${count} ocorrência(s)`);
      for (const sample of samples) lines.push(`      ${sample}`);
      if (count > samples.length)
        lines.push(`      ... e mais ${count - samples.length}`);
    }
    return lines.join("\n");
  }
}

function extractArray(data: unknown, file: string): unknown[] {
  if (Array.isArray(data)) return data;
  if (data !== null && typeof data === "object") {
    const arrays = Object.values(data).filter(Array.isArray);
    if (arrays.length === 1) return arrays[0];
  }
  throw new UserError(
    `${file}: esperado um array de registros na raiz do arquivo.`,
  );
}

async function readAndValidate<T>(
  file: string,
  schema: ZodType<T>,
  problems: Problems,
): Promise<T[]> {
  const fullPath = path.join(DATA_DIR, file);
  let raw: string;
  try {
    raw = await readFile(fullPath, "utf8");
  } catch {
    throw new UserError(
      `Arquivo não encontrado: ${fullPath}. Coloque os JSONs do case em ./data (ou defina DATA_DIR).`,
    );
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new UserError(
      `${file}: JSON inválido (${err instanceof Error ? err.message : String(err)}).`,
    );
  }

  const records = extractArray(parsed, file);

  if (records.length === 0) {
    throw new UserError(
      `${file}: arquivo sem registros. A carga não substitui dados por um arquivo vazio.`,
    );
  }

  const validated: T[] = [];
  for (const [index, record] of records.entries()) {
    const result = schema.safeParse(record);
    if (result.success) {
      validated.push(result.data);
      continue;
    }
    for (const issue of result.error.issues) {
      const field = issue.path.length > 0 ? `.${issue.path.join(".")}` : "";
      problems.add(
        `${file} (formato)`,
        `registro ${index}${field}: ${issue.message}`,
      );
    }
  }
  return validated;
}

function checkIntegrity(
  { sectors, companies, trade, chain }: Dataset,
  problems: Problems,
): void {
  const sectorIds = new Set<string>();
  for (const { id } of sectors) {
    if (sectorIds.has(id)) problems.add("setores.json (id duplicado)", id);
    sectorIds.add(id);
  }

  const companyByCnpj = new Map<string, Company>();
  for (const company of companies) {
    const { cnpj } = company;
    if (companyByCnpj.has(cnpj))
      problems.add("empresas.json (CNPJ duplicado)", cnpj);
    companyByCnpj.set(cnpj, company);
  }

  const seenChain = new Set<string>();
  for (const relation of chain) {
    const key = `${relation.origin_sector_id}>${relation.destination_sector_id}`;
    if (seenChain.has(key))
      problems.add("cadeia.json (relação duplicada)", key);
    seenChain.add(key);
  }

  for (const { cnpj, sector_id } of companies) {
    if (!sectorIds.has(sector_id)) {
      problems.add(
        "empresas.json (setorId inexistente)",
        `empresa ${cnpj} → setor ${sector_id}`,
      );
    }
  }
  for (const { origin_sector_id, destination_sector_id } of chain) {
    if (!sectorIds.has(origin_sector_id)) {
      problems.add(
        "cadeia.json (setor inexistente)",
        `origemSetorId ${origin_sector_id}`,
      );
    }
    if (!sectorIds.has(destination_sector_id)) {
      problems.add(
        "cadeia.json (setor inexistente)",
        `destinoSetorId ${destination_sector_id}`,
      );
    }
  }

  for (const [index, { cnpj, state, sector_id }] of trade.entries()) {
    const company = companyByCnpj.get(cnpj);
    if (!company) {
      problems.add(
        "comercio_exterior.json (CNPJ inexistente em empresas.json)",
        `registro ${index}: ${cnpj}`,
      );
      continue;
    }
    if (!sectorIds.has(sector_id)) {
      problems.add(
        "comercio_exterior.json (setorId inexistente)",
        `registro ${index}: ${sector_id}`,
      );
    }
    if (company.state !== state) {
      problems.add(
        "comercio_exterior.json (uf diverge da empresa)",
        `registro ${index}: operação ${state}, empresa ${company.state} (${cnpj})`,
      );
    }
    if (company.sector_id !== sector_id) {
      problems.add(
        "comercio_exterior.json (setorId diverge da empresa)",
        `registro ${index}: operação ${sector_id}, empresa ${company.sector_id} (${cnpj})`,
      );
    }
  }
}

async function readDataset(): Promise<Dataset> {
  const problems = new Problems();
  const dataset: Dataset = {
    sectors: await readAndValidate(FILES.sectors.file, sectorSchema, problems),
    companies: await readAndValidate(
      FILES.companies.file,
      companySchema,
      problems,
    ),
    trade: await readAndValidate(FILES.trade.file, tradeSchema, problems),
    chain: await readAndValidate(FILES.chain.file, chainSchema, problems),
  };

  // A validação de referências depende de todos os registros terem formato válido.
  if (problems.isEmpty) checkIntegrity(dataset, problems);
  if (!problems.isEmpty) {
    throw new UserError(
      `Os dados têm problemas. Nada foi gravado no banco.\n${problems.format()}`,
    );
  }

  return dataset;
}

/** Informativo (RFC 0003/0004): a chave candidata de foreign_trade é única nos dados? */
function reportCandidateKey(trade: Trade[]): void {
  const seen = new Set<string>();
  let duplicates = 0;
  for (const { year, month, cnpj, partner_country, flow } of trade) {
    const key = [year, month, cnpj, partner_country, flow].join("|");
    if (seen.has(key)) duplicates += 1;
    seen.add(key);
  }
  if (duplicates > 0) {
    console.warn(
      `[seed] Aviso: ${duplicates} ${duplicates === 1 ? "operação repetida" : "operações repetidas"} ` +
        "por ano, mês, CNPJ, país e fluxo. A carga continua.",
    );
  }
}

async function syncReferenceData(
  client: Client,
  { sectors, companies, chain }: Dataset,
): Promise<void> {
  const sectorIds = sectors.map(({ id }) => id);
  const companyCnpjs = companies.map(({ cnpj }) => cnpj);
  const chainOrigins = chain.map(({ origin_sector_id }) => origin_sector_id);
  const chainDestinations = chain.map(
    ({ destination_sector_id }) => destination_sector_id,
  );

  await client.query(
    `INSERT INTO sectors (id, name, group_name)
     SELECT * FROM unnest($1::text[], $2::text[], $3::text[])
     ON CONFLICT (id) DO UPDATE
       SET name = EXCLUDED.name, group_name = EXCLUDED.group_name
       WHERE (sectors.name, sectors.group_name) IS DISTINCT FROM (EXCLUDED.name, EXCLUDED.group_name)`,
    [
      sectorIds,
      sectors.map(({ name }) => name),
      sectors.map(({ group_name }) => group_name),
    ],
  );

  await client.query(
    `INSERT INTO companies (cnpj, legal_name, state, sector_id, size)
     SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[])
     ON CONFLICT (cnpj) DO UPDATE
       SET legal_name = EXCLUDED.legal_name, state = EXCLUDED.state,
           sector_id = EXCLUDED.sector_id, size = EXCLUDED.size
       WHERE (companies.legal_name, companies.state, companies.sector_id, companies.size)
             IS DISTINCT FROM (EXCLUDED.legal_name, EXCLUDED.state, EXCLUDED.sector_id, EXCLUDED.size)`,
    [
      companyCnpjs,
      companies.map(({ legal_name }) => legal_name),
      companies.map(({ state }) => state),
      companies.map(({ sector_id }) => sector_id),
      companies.map(({ size }) => size),
    ],
  );

  await client.query(
    `INSERT INTO supply_chain (origin_sector_id, destination_sector_id, intensity)
     SELECT * FROM unnest($1::text[], $2::text[], $3::numeric[])
     ON CONFLICT (origin_sector_id, destination_sector_id) DO UPDATE
       SET intensity = EXCLUDED.intensity
       WHERE supply_chain.intensity IS DISTINCT FROM EXCLUDED.intensity`,
    [
      chainOrigins,
      chainDestinations,
      chain.map(({ intensity }) => String(intensity)),
    ],
  );

  // Remove os registros ausentes nos JSONs na ordem exigida pelas FKs.
  await client.query(
    `DELETE FROM supply_chain sc
     WHERE NOT EXISTS (
       SELECT 1 FROM unnest($1::text[], $2::text[]) AS f(origin_id, destination_id)
       WHERE f.origin_id = sc.origin_sector_id AND f.destination_id = sc.destination_sector_id
     )`,
    [chainOrigins, chainDestinations],
  );
  await client.query("DELETE FROM companies WHERE cnpj <> ALL($1::text[])", [
    companyCnpjs,
  ]);
  await client.query("DELETE FROM sectors WHERE id <> ALL($1::text[])", [
    sectorIds,
  ]);
}

async function insertTrade(client: Client, trade: Trade[]): Promise<void> {
  for (let offset = 0; offset < trade.length; offset += BATCH_SIZE) {
    const batch = trade.slice(offset, offset + BATCH_SIZE);
    await client.query(
      `INSERT INTO foreign_trade
         (year, month, cnpj, state, sector_id, partner_country, flow, fob_value_usd, weight_kg)
       SELECT * FROM unnest(
         $1::smallint[], $2::smallint[], $3::text[], $4::text[], $5::text[],
         $6::text[], $7::text[], $8::numeric[], $9::numeric[]
       )`,
      [
        batch.map(({ year }) => year),
        batch.map(({ month }) => month),
        batch.map(({ cnpj }) => cnpj),
        batch.map(({ state }) => state),
        batch.map(({ sector_id }) => sector_id),
        batch.map(({ partner_country }) => partner_country),
        batch.map(({ flow }) => flow),
        batch.map(({ fob_value_usd }) => String(fob_value_usd)),
        batch.map(({ weight_kg }) => String(weight_kg)),
      ],
    );
  }
}

async function writeDataset(client: Client, dataset: Dataset): Promise<void> {
  const { rows } = await client.query<{ ready: boolean }>(
    `SELECT (to_regclass('public.sectors') IS NOT NULL
         AND to_regclass('public.companies') IS NOT NULL
         AND to_regclass('public.foreign_trade') IS NOT NULL
         AND to_regclass('public.supply_chain') IS NOT NULL) AS ready`,
  );

  if (!rows[0].ready) {
    throw new UserError(
      "As tabelas ainda não existem. Rode `npm run db:migrate",
    );
  }

  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1)", [LOCK_SEED]);

    await client.query("TRUNCATE foreign_trade RESTART IDENTITY");
    await syncReferenceData(client, dataset);
    await insertTrade(client, dataset.trade);
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    const reason = err instanceof Error ? err.message : String(err);
    throw new UserError(`Falha ao gravar no banco: ${reason}`);
  }
}

async function summarize(client: Client): Promise<string> {
  const { rows } = await client.query<{
    sectors: number;
    companies: number;
    trade: number;
    chain: number;
    total_fob: string;
  }>(
    `SELECT
       (SELECT count(*) FROM sectors)::int        AS sectors,
       (SELECT count(*) FROM companies)::int      AS companies,
       (SELECT count(*) FROM foreign_trade)::int  AS trade,
       (SELECT count(*) FROM supply_chain)::int   AS chain,
       (SELECT COALESCE(SUM(fob_value_usd), 0) FROM foreign_trade)::text AS total_fob`,
  );
  const { sectors, companies, trade, chain, total_fob } = rows[0];
  const fmt = new Intl.NumberFormat("pt-BR");
  const count = (label: string, actual: number, expected: number): string => {
    const warning = actual === expected ? "" : ` (esperado: ${fmt.format(expected)})`;
    return `${label}=${fmt.format(actual)}${warning}`;
  };

  return [
    count("sectors", sectors, FILES.sectors.expected),
    count("companies", companies, FILES.companies.expected),
    count("foreign_trade", trade, FILES.trade.expected),
    count("supply_chain", chain, FILES.chain.expected),
    `total FOB (USD)=${total_fob}`,
  ].join(", ");
}

async function main(): Promise<void> {
  const started = Date.now();

  const dataset = await readDataset();
  reportCandidateKey(dataset.trade);

  const client = await connect();
  let summary: string;
  try {
    await writeDataset(client, dataset);
    summary = await summarize(client);
  } finally {
    await client.end();
  }

  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`[seed] Carga concluída em ${seconds}s. ${summary}`);
}

void runScript("seed", main);
