---
name: pin-api
description: Use when adding, changing, debugging, or reviewing the PIN project's Next.js API routes, validation, SQL repositories, response contracts, or Postman collection.
---

# PIN API

Use this skill for API work in this repository. Read the relevant RFC and current implementation before making changes; the RFCs describe intended behavior, while code and migrations show what is currently implemented.

## Sources of truth

- API contract and HTTP semantics: `docs/rfc/0005-api-contract.md`.
- Layer boundaries and SQL/service split: `docs/rfc/0001-layered-architecture.md`.
- Schema, table and index details: `docs/rfc/0003-data-model-and-indexes.md` and `db/migrations/`.
- Overview calculations: `docs/rfc/0006-change-and-share-calculation.md`.
- Testing expectations: `docs/rfc/0009-testing-strategy.md`.
- Shared response types: `src/types/api.ts`.

When an implementation appears to conflict with an RFC, establish whether the RFC or code was intentionally changed before changing behavior. Keep the public contract in English; user-facing error messages remain Portuguese.

## Architecture

Keep dependencies flowing in this direction:

`src/app/api/*/route.ts` → `src/server/services/*` → `src/server/repositories/*` → `src/lib/db.ts` → PostgreSQL

- Route handlers parse query parameters, call application logic, and translate outcomes into HTTP responses. Keep SQL and business calculations out of routes.
- Services implement response transformations and business rules without depending on Next.js or SQL.
- Repositories execute parameterized SQL and return aggregate or domain records. They are the API's database access layer.
- API database access uses the shared `query` helper in `src/lib/db.ts`, which owns the PostgreSQL pool and reads `DATABASE_URL`. Do not use the script-oriented `src/lib/connection.ts` from repositories.
- Keep server-only imports in services and repositories. Add `export const dynamic = "force-dynamic"` to API route handlers.
- Use `jsonResponse` from `src/lib/validation.ts` so success and error responses include `application/json; charset=utf-8`.
- Keep response DTOs in `src/types/api.ts`; keep endpoint paths centralized in `src/lib/api-client.ts`.

## Endpoints and invariants

### `GET /api/overview`

Required query parameters:

- `flow`: exactly `export` or `import`.
- `startYear`, `endYear`: exactly four digits; `endYear` must be greater than or equal to `startYear`.

Optional query parameters:

- `state`: one of the 27 Brazilian state abbreviations, case-insensitive; normalize to uppercase.
- `sectorId`: `S` plus two digits and must exist in `sectors`.

Behavior to preserve:

- Reject repeated recognized parameters with 400. Ignore unknown parameters.
- An unknown but well-formed `sectorId` is a 400 parameter error, not a 404.
- `sectorId` filters only `monthlySeries`. It must not change KPIs or `topSectors`.
- All sums, distinct-company counts, monthly grouping, sector ranking, and coverage queries happen in SQL with bound values. The service receives aggregates, not raw trade rows.
- `kpis.totalValueUsd` sums the full flow/state/current-period slice. `companyCount` counts distinct companies with a current-period operation.
- `previousPeriodChangePct` compares the current period with the immediately preceding period of equal duration. Return `null` if that entire previous period is not inside the database's min/max month coverage, or its total is zero. Otherwise use `(current - previous) / previous * 100`; do not round.
- Return every month from January of `startYear` through December of `endYear`; months without operations have `valueUsd: 0`.
- Return at most ten sectors, ordered by value descending then `sectorId` ascending. `sharePct` uses the full current-period total across all sectors, not the top-ten subtotal.
- Years outside data coverage are valid input and normally produce zero-valued output; do not reject them solely for being outside coverage.

### `GET /api/supply-chain`

- `cnpj` is required. Remove only `.`, `/`, and `-`, then require exactly 14 digits. Do not validate CNPJ check digits; source CNPJs are intentionally synthetic.
- A well-formed CNPJ absent from `companies` returns 404.
- `levels` defaults to `1`; `levels=2` is reserved and must return 400 until implemented.
- Format CNPJ in response objects as `99.000.010/0001-95`.
- `level: -1` means upstream suppliers (`target` is the company's sector); `level: 1` means downstream buyers (`source` is the company's sector); the company's sector is level 0.
- A sector can appear in both upstream and downstream roles and must remain represented in both roles. Preserve edge direction.
- `companyCount` counts all registered companies in a sector, including those without foreign-trade operations.
- Keep node/edge ordering deterministic: intensity descending, then sector ID.

### `GET /api/companies`

- Return all companies, including companies without foreign-trade records.
- Order by `legalName` and then CNPJ for deterministic results.
- Return formatted CNPJ plus `legalName`, `state`, and `sectorId`.
- Search parameter `q` is not part of the current contract; do not add it without an explicit requirement.

## Validation and error responses

Use the Zod schemas and parsing helpers in `src/lib/validation.ts`; keep validation failures explicit rather than silently defaulting required inputs.

All errors use `{ code, message, details }`:

- 400: `INVALID_PARAMETER`; `details` identifies each invalid query parameter.
- 404: `COMPANY_NOT_FOUND` for a missing company only.
- 500: `INTERNAL_ERROR`; log the actual exception server-side, but never expose SQL, stack traces, connection details, or other internals in the response.

Use `RequestValidationError` for invalid input and `CompanyNotFoundError` for the expected 404 path so the shared response mapper produces the contract consistently.

## Postman and documentation

Keep `postman/pin-fiep.postman_collection.json` and `postman/pin-fiep.postman_environment.json` aligned with the contract. The collection should use `{{baseUrl}}` and include success and representative error checks for each endpoint. Keep the README's API summary and RFC 0005 consistent when changing routes, parameters, response fields, or status behavior.

## Working checklist

1. Read the relevant RFC, route, service, repository, DTO, schema, and migration before editing.
2. Make the smallest change in the correct layer; bind every SQL value as a query parameter.
3. Preserve the API contract and the overview/supply-chain invariants above.
4. Update focused Postman checks and directly related documentation when behavior changes.
5. Inspect `package.json` for available validation commands. This repository's RFC 0009 expects repository tests against PostgreSQL and service/route tests; do not claim those tests ran unless they actually did.
6. This project uses a customized, newer Next.js release. Before changing Next.js APIs or route conventions, read the relevant guide under `node_modules/next/dist/docs/` and heed `AGENTS.md`.
