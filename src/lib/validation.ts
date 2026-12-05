import { z } from "zod";
import type { ApiErrorDetail } from "@/types/api";

const states = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO",
  "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI",
  "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
] as const;

export class RequestValidationError extends Error {
  constructor(readonly details: ApiErrorDetail[]) {
    super("Um ou mais parâmetros são inválidos.");
    this.name = "RequestValidationError";
  }
}

export class CompanyNotFoundError extends Error {
  constructor() {
    super("A empresa informada não foi encontrada.");
    this.name = "CompanyNotFoundError";
  }
}

const yearSchema = z
  .string({ error: "O ano é obrigatório." })
  .regex(/^\d{4}$/, "O ano deve conter exatamente quatro dígitos.")
  .transform(Number);

const overviewSchema = z
  .object({
    flow: z.enum(["export", "import"], {
      error: "flow é obrigatório e deve ser export ou import.",
    }),
    startYear: yearSchema,
    endYear: yearSchema,
    state: z
      .string()
      .trim()
      .toUpperCase()
      .pipe(z.enum(states, { error: "state deve ser uma UF brasileira válida." }))
      .optional(),
    sectorId: z
      .string()
      .regex(/^S\d{2}$/, "sectorId deve seguir o formato S seguido de dois dígitos.")
      .optional(),
  })
  .refine((params) => params.endYear >= params.startYear, {
    path: ["endYear"],
    message: "endYear deve ser maior ou igual a startYear.",
  });

const supplyChainSchema = z.object({
  cnpj: z
    .string({ error: "cnpj é obrigatório." })
    .transform((value) => value.replace(/[./-]/g, ""))
    .refine((value) => /^\d{14}$/.test(value), {
      message: "cnpj deve conter 14 dígitos, com ou sem pontuação.",
    }),
  levels: z
    .enum(["1", "2"], { error: "levels deve ser 1 ou 2." })
    .default("1"),
});

function readUniqueParams(
  searchParams: URLSearchParams,
  names: string[],
): Record<string, string | undefined> {
  const values: Record<string, string | undefined> = {};
  const duplicates: ApiErrorDetail[] = [];

  for (const name of names) {
    const allValues = searchParams.getAll(name);
    if (allValues.length > 1) {
      duplicates.push({
        parameter: name,
        message: `${name} não pode ser informado mais de uma vez.`,
      });
    } else {
      values[name] = allValues[0];
    }
  }

  if (duplicates.length > 0) {
    throw new RequestValidationError(duplicates);
  }

  return values;
}

function parseOrThrow<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (result.success) {
    return result.data;
  }

  throw new RequestValidationError(
    result.error.issues.map((issue) => ({
      parameter: issue.path[0]?.toString() ?? "query",
      message: issue.message,
    })),
  );
}

export function parseOverviewParams(searchParams: URLSearchParams) {
  const input = readUniqueParams(searchParams, [
    "flow",
    "startYear",
    "endYear",
    "state",
    "sectorId",
  ]);
  return parseOrThrow(overviewSchema, input);
}

export function parseSupplyChainParams(searchParams: URLSearchParams) {
  const input = readUniqueParams(searchParams, ["cnpj", "levels"]);
  const params = parseOrThrow(supplyChainSchema, input);

  if (params.levels === "2") {
    throw new RequestValidationError([
      {
        parameter: "levels",
        message: "levels=2 ainda não é suportado; use levels=1.",
      },
    ]);
  }

  return { cnpj: params.cnpj };
}

export function jsonResponse(
  body: unknown,
  init?: ResponseInit,
): Response {
  const headers = new Headers(init?.headers);
  headers.set("Content-Type", "application/json; charset=utf-8");
  return Response.json(body, { ...init, headers });
}

export function createApiErrorResponse(error: unknown): Response {
  if (error instanceof RequestValidationError) {
    return jsonResponse(
      {
        code: "INVALID_PARAMETER",
        message: error.message,
        details: error.details,
      },
      { status: 400 },
    );
  }

  if (error instanceof CompanyNotFoundError) {
    return jsonResponse(
      {
        code: "COMPANY_NOT_FOUND",
        message: error.message,
        details: [],
      },
      { status: 404 },
    );
  }

  console.error("Falha inesperada na API:", error);
  return jsonResponse(
    {
      code: "INTERNAL_ERROR",
      message: "Ocorreu um erro interno. Tente novamente mais tarde.",
      details: [],
    },
    { status: 500 },
  );
}