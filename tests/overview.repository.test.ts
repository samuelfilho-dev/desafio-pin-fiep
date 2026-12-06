import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  closeTestDatabase,
  initializeTestDatabase,
  resetDatabase,
  testPool,
} from "./setup";
import {
  getCoverage,
  getMonthlyAggregates,
  getOverviewTotals,
  getTopSectors,
  sectorExists,
} from "@/server/repositories/overview.repository";

async function addSector(id: string, name = `Sector ${id}`) {
  await testPool.query(
    "INSERT INTO sectors (id, name, group_name) VALUES ($1, $2, $3)",
    [id, name, "Test"],
  );
}

async function addCompany(cnpj: string, sectorId: string, state = "PR") {
  await testPool.query(
    "INSERT INTO companies (cnpj, legal_name, state, sector_id, size) VALUES ($1, $2, $3, $4, $5)",
    [cnpj, `Company ${cnpj}`, state, sectorId, "Medium"],
  );
}

async function addTrade(
  cnpj: string,
  sectorId: string,
  state: string,
  year: number,
  month: number,
  flow: "export" | "import",
  value: number,
) {
  await testPool.query(
    `INSERT INTO foreign_trade
      (year, month, cnpj, state, sector_id, partner_country, flow, fob_value_usd, weight_kg)
     VALUES ($1,$2,$3,$4,$5,'Brasil',$6,$7,10)`,
    [year, month, cnpj, state, sectorId, flow, value],
  );
}

beforeAll(initializeTestDatabase);
beforeEach(resetDatabase);
afterAll(closeTestDatabase);

describe("overview repository", () => {
  it("separa exportação e importação e soma empresas distintas", async () => {
    await addSector("S01");
    await addCompany("99000001000195", "S01");
    await addTrade("99000001000195", "S01", "PR", 2024, 1, "export", 100);
    await addTrade("99000001000195", "S01", "PR", 2024, 2, "export", 250);
    await addTrade("99000001000195", "S01", "PR", 2024, 3, "import", 999);

    const totals = await getOverviewTotals("export", undefined, 2024, 2024, 2023);
    expect(totals).toEqual({ currentTotal: 350, previousTotal: 0, companyCount: 1 });

    const imports = await getOverviewTotals("import", undefined, 2024, 2024, 2023);
    expect(imports.currentTotal).toBe(999);
  });

  it("filtra UF e intervalo de anos", async () => {
    await addSector("S01");
    await addCompany("99000001000195", "S01", "PR");
    await addCompany("99000001000196", "S01", "SC");
    await addTrade("99000001000195", "S01", "PR", 2023, 12, "export", 100);
    await addTrade("99000001000196", "S01", "SC", 2024, 1, "export", 250);
    await addTrade("99000001000195", "S01", "PR", 2025, 1, "export", 400);

    expect(await getOverviewTotals("export", "PR", 2024, 2024, 2023)).toEqual({
      currentTotal: 0,
      previousTotal: 100,
      companyCount: 0,
    });
    expect((await getOverviewTotals("export", "PR", 2023, 2025, 2020)).currentTotal).toBe(500);
  });

  it("calcula período anterior de mesma duração junto com o atual", async () => {
    await addSector("S01");
    await addCompany("99000001000195", "S01");
    await addTrade("99000001000195", "S01", "PR", 2022, 1, "export", 100);
    await addTrade("99000001000195", "S01", "PR", 2023, 1, "export", 200);
    await addTrade("99000001000195", "S01", "PR", 2024, 1, "export", 500);
    await addTrade("99000001000195", "S01", "PR", 2025, 1, "export", 600);

    expect(await getOverviewTotals("export", undefined, 2024, 2025, 2022)).toEqual({
      currentTotal: 1100,
      previousTotal: 300,
      companyCount: 1,
    });
  });

  it("ordena 12 setores e retorna somente 10 com empates por sectorId", async () => {
    await addSector("S01"); await addSector("S02"); await addSector("S03");
    await addSector("S04"); await addSector("S05"); await addSector("S06");
    await addSector("S07"); await addSector("S08"); await addSector("S09");
    await addSector("S10"); await addSector("S11"); await addSector("S12");
    await addCompany("99000001000195", "S01");
    for (let i = 1; i <= 12; i += 1) {
      const id = `S${String(i).padStart(2, "0")}`;
      await addTrade("99000001000195", id, "PR", 2024, 1, "export", i === 12 ? 100 : i);
    }

    const sectors = await getTopSectors("export", undefined, 2024, 2024);
    expect(sectors).toHaveLength(10);
    expect(sectors[0].sectorId).toBe("S12");
    expect(sectors.map((sector) => sector.sectorId)).not.toContain("S01");
  });

  it("filtra somente a série mensal pelo sectorId", async () => {
    await addSector("S01"); await addSector("S02");
    await addCompany("99000001000195", "S01");
    await addTrade("99000001000195", "S01", "PR", 2024, 1, "export", 100);
    await addTrade("99000001000195", "S02", "PR", 2024, 1, "export", 250);

    const filtered = await getMonthlyAggregates("export", undefined, 2024, 2024, "S01");
    expect(filtered).toEqual([{ year: 2024, month: 1, valueUsd: 100 }]);
  });

  it("devolve a cobertura da base por mês", async () => {
    await addSector("S01");
    await addCompany("99000001000195", "S01");
    await addTrade("99000001000195", "S01", "PR", 2022, 3, "export", 100);
    await addTrade("99000001000195", "S01", "PR", 2024, 11, "import", 200);
    expect(await getCoverage()).toEqual({ firstPeriod: "2022-03", lastPeriod: "2024-11" });
  });

  it("valida parâmetros vinculados em vez de interpretar aspas como SQL", async () => {
    await addSector("S01");
    expect(await sectorExists("PR'; DROP TABLE foreign_trade;--")).toBe(false);
    await testPool.query("SELECT 1 FROM foreign_trade");
  });
});