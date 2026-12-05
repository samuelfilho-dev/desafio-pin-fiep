/**
 * Carga idempotente dos quatro JSONs no PostgreSQL (RFC 0004).
 *
 * Etapas:
 *  1. Lê e valida o formato de cada arquivo (zod) e mapeia os campos para os nomes do banco.
 *  2. Valida a integridade em memória, ANTES de tocar no banco (chaves duplicadas, referências
 *     inexistentes, divergência de UF/setor entre operação e empresa).
 *  3. Grava tudo em UMA transação:
 *       - sectors, companies, supply_chain: upsert pela chave primária + remoção do que saiu do arquivo;
 *       - foreign_trade: substituição completa (TRUNCATE + INSERT em lotes via unnest).
 *  4. Imprime as contagens e avisa se divergirem das do enunciado.
 *
 * Executar duas vezes produz o mesmo estado. Qualquer falha reverte a transação inteira.
 */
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
const BATCH_SIZE = 5_000; // 9 parâmetros por instrução, independentemente do tamanho do lote (unnest)
const MAX_SAMPLES = 5;

// ---------------------------------------------------------------------------
// Coletor de problemas: agrupa por categoria e mostra poucos exemplos de cada.
// ---------------------------------------------------------------------------
class Problems {
  private readonly byCategory = new Map<string, { count: number; samples: string[] }>();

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
      for (const s of samples) lines.push(`      ${s}`);
      if (count > samples.length) lines.push(`      ... e mais ${count - samples.length}`);
    }
    return lines.join("\n");
  }
}

// ---------------------------------------------------------------------------
// 1. Leitura e validação de formato
// ---------------------------------------------------------------------------
function extractArray(data: unknown, file: string): unknown[] {
  if (Array.isArray(data)) return data;
  if (data !== null && typeof data === "object") {
    const arrays = Object.values(data).filter(Array.isArray);
    if (arrays.length === 1) return arrays[0] as unknown[];
  }
  throw new UserError(`${file}: esperado um array de registros na raiz do arquivo.`);
}

async function readAndValidate<T>(file: string, schema: ZodType<T>, problems: Problems): Promise<T[]> {
  const fullPath = path.join(DATA_DIR, file);
  let raw: string;
  try {
    raw = await readFile(fullPath, "utf8");
  } catch {
    throw new UserError(`Arquivo não encontrado: ${fullPath}. Coloque os JSONs do case em ./data (ou defina DATA_DIR).`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new UserError(`${file}: JSON inválido (${err instanceof Error ? err.message : String(err)}).`);
  }

  const records = extractArray(parsed, file);
  if (records.length === 0) {
    throw new UserError(`${file}: arquivo sem registros. A carga não substitui dados por um arquivo vazio.`);
  }

  const out: T[] = [];
  records.forEach((record, index) => {
    const result = schema.safeParse(record);
    if (result.success) {
      out.push(result.data);
      return;
    }
    for (const issue of result.error.issues) {
      const field = issue.path.length > 0 ? `.${issue.path.join(".")}` : "";
      problems.add(`${file} (formato)`, `registro ${index}${field}: ${issue.message}`);
    }
  });
  return out;
}

// ---------------------------------------------------------------------------
// 2. Integridade em memória
// ---------------------------------------------------------------------------
interface Dataset {
  sectors: Sector[];
  companies: Company[];
  trade: Trade[];
  chain: Chain[];
}

function checkIntegrity(d: Dataset, problems: Problems): void {
  // Chaves duplicadas (violariam a PK ou quebrariam o upsert).
  const seenSectors = new Set<string>();
  for (const s of d.sectors) {
    if (seenSectors.has(s.id)) problems.add("setores.json (id duplicado)", s.id);
    seenSectors.add(s.id);
  }

  const companyByCnpj = new Map<string, Company>();
  for (const c of d.companies) {
    if (companyByCnpj.has(c.cnpj)) problems.add("empresas.json (CNPJ duplicado)", c.cnpj);
    companyByCnpj.set(c.cnpj, c);
  }

  const seenChain = new Set<string>();
  for (const r of d.chain) {
    const key = `${r.origin_sector_id}>${r.destination_sector_id}`;
    if (seenChain.has(key)) problems.add("cadeia.json (relação duplicada)", key);
    seenChain.add(key);
  }

  // Referências.
  for (const c of d.companies) {
    if (!seenSectors.has(c.sector_id)) {
      problems.add("empresas.json (setorId inexistente)", `empresa ${c.cnpj} → setor ${c.sector_id}`);
    }
  }
  for (const r of d.chain) {
    if (!seenSectors.has(r.origin_sector_id)) {
      problems.add("cadeia.json (setor inexistente)", `origemSetorId ${r.origin_sector_id}`);
    }
    if (!seenSectors.has(r.destination_sector_id)) {
      problems.add("cadeia.json (setor inexistente)", `destinoSetorId ${r.destination_sector_id}`);
    }
  }

  // Operações: empresa existe, setor existe, e uf/setorId repetidos coincidem com os da empresa.
  d.trade.forEach((t, index) => {
    const company = companyByCnpj.get(t.cnpj);
    if (!company) {
      problems.add("comercio_exterior.json (CNPJ inexistente em empresas.json)", `registro ${index}: ${t.cnpj}`);
      return;
    }
    if (!seenSectors.has(t.sector_id)) {
      problems.add("comercio_exterior.json (setorId inexistente)", `registro ${index}: ${t.sector_id}`);
    }
    if (company.state !== t.state) {
      problems.add(
        "comercio_exterior.json (uf diverge da empresa)",
        `registro ${index}: operação ${t.state}, empresa ${company.state} (${t.cnpj})`,
      );
    }
    if (company.sector_id !== t.sector_id) {
      problems.add(
        "comercio_exterior.json (setorId diverge da empresa)",
        `registro ${index}: operação ${t.sector_id}, empresa ${company.sector_id} (${t.cnpj})`,
      );
    }
  });
}

/** Informativo (RFC 0003/0004): a chave candidata de foreign_trade é única nos dados? */
function reportCandidateKey(trade: Trade[]): void {
  const seen = new Set<string>();
  let duplicates = 0;
  for (const t of trade) {
    const key = [t.year, t.month, t.cnpj, t.partner_country, t.flow].join("|");
    if (seen.has(key)) duplicates += 1;
    seen.add(key);
  }
  console.log(
    duplicates === 0
      ? "[seed] chave candidata (ano, mês, CNPJ, país, fluxo) é única nos dados: uma restrição UNIQUE seria possível (RFC 0003)."
      : `[seed] aviso: ${duplicates} operação(ões) repetem a chave candidata (ano, mês, CNPJ, país, fluxo); ` +
          "UNIQUE nessa chave não seria possível (RFC 0003). A carga não é afetada.",
  );
}

// ---------------------------------------------------------------------------
// 3. Escrita no banco
// ---------------------------------------------------------------------------
const num = (v: number): string => String(v); // numéricos vão como texto e são convertidos no banco

function* batches<T>(items: T[], size: number): Generator<T[]> {
  for (let i = 0; i < items.length; i += size) yield items.slice(i, i + size);
}

async function writeAll(client: Client, d: Dataset): Promise<void> {
  await client.query("SELECT pg_advisory_xact_lock($1)", [LOCK_SEED]);

  // Libera as FKs: foreign_trade é recarregada por inteiro no final.
  await client.query("TRUNCATE foreign_trade RESTART IDENTITY");

  await client.query(
    `INSERT INTO sectors (id, name, group_name)
     SELECT * FROM unnest($1::text[], $2::text[], $3::text[])
     ON CONFLICT (id) DO UPDATE
       SET name = EXCLUDED.name, group_name = EXCLUDED.group_name
       WHERE (sectors.name, sectors.group_name) IS DISTINCT FROM (EXCLUDED.name, EXCLUDED.group_name)`,
    [d.sectors.map((s) => s.id), d.sectors.map((s) => s.name), d.sectors.map((s) => s.group_name)],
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
      d.companies.map((c) => c.cnpj),
      d.companies.map((c) => c.legal_name),
      d.companies.map((c) => c.state),
      d.companies.map((c) => c.sector_id),
      d.companies.map((c) => c.size),
    ],
  );

  const chainOrigins = d.chain.map((r) => r.origin_sector_id);
  const chainDestinations = d.chain.map((r) => r.destination_sector_id);
  await client.query(
    `INSERT INTO supply_chain (origin_sector_id, destination_sector_id, intensity)
     SELECT * FROM unnest($1::text[], $2::text[], $3::numeric[])
     ON CONFLICT (origin_sector_id, destination_sector_id) DO UPDATE
       SET intensity = EXCLUDED.intensity
       WHERE supply_chain.intensity IS DISTINCT FROM EXCLUDED.intensity`,
    [chainOrigins, chainDestinations, d.chain.map((r) => num(r.intensity))],
  );

  // Remove o que saiu dos arquivos, para o banco refletir exatamente os JSONs.
  // Ordem respeita as FKs: cadeia → empresas → setores (foreign_trade já está vazia).
  await client.query(
    `DELETE FROM supply_chain sc
     WHERE NOT EXISTS (
       SELECT 1 FROM unnest($1::text[], $2::text[]) AS f(origin_id, destination_id)
       WHERE f.origin_id = sc.origin_sector_id AND f.destination_id = sc.destination_sector_id
     )`,
    [chainOrigins, chainDestinations],
  );
  await client.query("DELETE FROM companies WHERE cnpj <> ALL($1::text[])", [d.companies.map((c) => c.cnpj)]);
  await client.query("DELETE FROM sectors WHERE id <> ALL($1::text[])", [d.sectors.map((s) => s.id)]);

  // foreign_trade: inserção em lotes. Um array por coluna; 9 parâmetros por instrução.
  for (const batch of batches(d.trade, BATCH_SIZE)) {
    await client.query(
      `INSERT INTO foreign_trade
         (year, month, cnpj, state, sector_id, partner_country, flow, fob_value_usd, weight_kg)
       SELECT * FROM unnest(
         $1::smallint[], $2::smallint[], $3::text[], $4::text[], $5::text[],
         $6::text[], $7::text[], $8::numeric[], $9::numeric[]
       )`,
      [
        batch.map((t) => t.year),
        batch.map((t) => t.month),
        batch.map((t) => t.cnpj),
        batch.map((t) => t.state),
        batch.map((t) => t.sector_id),
        batch.map((t) => t.partner_country),
        batch.map((t) => t.flow),
        batch.map((t) => num(t.fob_value_usd)),
        batch.map((t) => num(t.weight_kg)),
      ],
    );
  }
}

// ---------------------------------------------------------------------------
// 4. Resumo
// ---------------------------------------------------------------------------
async function summarize(client: Client): Promise<void> {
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
  const r = rows[0];
  const fmt = new Intl.NumberFormat("pt-BR");
  const line = (label: string, actual: number, expected: number): string =>
    `  ${label.padEnd(16)} ${fmt.format(actual).padStart(8)}${actual === expected ? "" : `   (aviso: o enunciado informa ${fmt.format(expected)})`}`;

  console.log("[seed] contagens no banco:");
  console.log(line("sectors", r.sectors, FILES.sectors.expected));
  console.log(line("companies", r.companies, FILES.companies.expected));
  console.log(line("foreign_trade", r.trade, FILES.trade.expected));
  console.log(line("supply_chain", r.chain, FILES.chain.expected));
  console.log(`  soma fob_value_usd = ${r.total_fob}`);
}

// ---------------------------------------------------------------------------
async function main(): Promise<void> {
  const started = Date.now();
  const problems = new Problems();

  console.log(`[seed] lendo arquivos de ${DATA_DIR}`);
  const dataset: Dataset = {
    sectors: await readAndValidate(FILES.sectors.file, sectorSchema, problems),
    companies: await readAndValidate(FILES.companies.file, companySchema, problems),
    trade: await readAndValidate(FILES.trade.file, tradeSchema, problems),
    chain: await readAndValidate(FILES.chain.file, chainSchema, problems),
  };

  // Só confere integridade se o formato estava correto (evita ruído em cascata).
  if (problems.isEmpty) checkIntegrity(dataset, problems);
  if (!problems.isEmpty) {
    throw new UserError(`Os dados têm problemas. Nada foi gravado no banco.\n${problems.format()}`);
  }
  reportCandidateKey(dataset.trade);

  const client = await connect();
  try {
    const { rows } = await client.query<{ ready: boolean }>(
      `SELECT (to_regclass('public.sectors') IS NOT NULL
           AND to_regclass('public.companies') IS NOT NULL
           AND to_regclass('public.foreign_trade') IS NOT NULL
           AND to_regclass('public.supply_chain') IS NOT NULL) AS ready`,
    );

    if (!rows[0].ready) {
      throw new UserError("As tabelas ainda não existem. Rode `npm run db:migrate` antes da carga (ou `npm run db:setup`).");
    }

    try {
      await client.query("BEGIN");
      await writeAll(client, dataset);
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      const reason = err instanceof Error ? err.message : String(err);
      throw new UserError(
        `Falha ao gravar no banco: ${reason}. A transação foi revertida e o banco permanece como estava.`,
      );
    }

    await summarize(client);
  } finally {
    await client.end();
  }

  console.log(`[seed] concluído em ${((Date.now() - started) / 1000).toFixed(1)}s.`);
}

void runScript("seed", main);