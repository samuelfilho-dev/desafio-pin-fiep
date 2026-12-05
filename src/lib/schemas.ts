/**
 * Validação de formato (zod) e mapeamento dos campos dos JSONs de origem
 * (português) para os nomes do banco (inglês). RFC 0004.
 *
 * O dígito verificador do CNPJ NÃO é validado: os CNPJs da base são sintéticos
 * e inválidos de propósito (seção 3 do enunciado).
 */
import { z } from "zod";

const nonEmpty = z.string().trim().min(1);

/** CNPJ com ou sem pontuação → 14 dígitos. */
const cnpj = z
  .string()
  .transform((v) => v.replace(/\D/g, ""))
  .refine((v) => v.length === 14, { message: "CNPJ deve ter 14 dígitos (com ou sem pontuação)" });

/** UF com duas letras, normalizada para maiúsculas. */
const uf = z
  .string()
  .trim()
  .length(2, { message: "UF deve ter duas letras" })
  .transform((v) => v.toUpperCase());

/** Os valores do JSON são em português; o banco e a API usam 'export' e 'import'. */
const flow = z.enum(["exportacao", "importacao"]).transform((v) => (v === "exportacao" ? "export" : "import"));

export const sectorSchema = z
  .object({ id: nonEmpty, nome: nonEmpty, grupo: nonEmpty })
  .transform((r) => ({ id: r.id, name: r.nome, group_name: r.grupo }));

export const companySchema = z
  .object({ cnpj, razaoSocial: nonEmpty, uf, setorId: nonEmpty, porte: nonEmpty })
  .transform((r) => ({
    cnpj: r.cnpj,
    legal_name: r.razaoSocial,
    state: r.uf,
    sector_id: r.setorId,
    size: r.porte,
  }));

export const tradeSchema = z
  .object({
    ano: z.number().int().min(1900).max(2100),
    mes: z.number().int().min(1).max(12),
    cnpj,
    uf,
    setorId: nonEmpty,
    paisParceiro: nonEmpty,
    fluxo: flow,
    valorUsdFob: z.number().finite().min(0, { message: "valorUsdFob não pode ser negativo" }),
    pesoKg: z.number().finite().min(0, { message: "pesoKg não pode ser negativo" }),
  })
  .transform((r) => ({
    year: r.ano,
    month: r.mes,
    cnpj: r.cnpj,
    state: r.uf,
    sector_id: r.setorId,
    partner_country: r.paisParceiro,
    flow: r.fluxo,
    fob_value_usd: r.valorUsdFob,
    weight_kg: r.pesoKg,
  }));

export const chainSchema = z
  .object({
    origemSetorId: nonEmpty,
    destinoSetorId: nonEmpty,
    intensidade: z.number().finite().min(0).max(1),
  })
  .transform((r) => ({
    origin_sector_id: r.origemSetorId,
    destination_sector_id: r.destinoSetorId,
    intensity: r.intensidade,
  }));

export type Sector = z.output<typeof sectorSchema>;
export type Company = z.output<typeof companySchema>;
export type Trade = z.output<typeof tradeSchema>;
export type Chain = z.output<typeof chainSchema>;

/** Nomes dos arquivos e contagens esperadas pelo enunciado (seção 3). Divergência gera aviso, não erro. */
export const FILES = {
  sectors: { file: "setores.json", expected: 25 },
  companies: { file: "empresas.json", expected: 400 },
  trade: { file: "comercio_exterior.json", expected: 34_059 },
  chain: { file: "cadeia.json", expected: 80 },
} as const;