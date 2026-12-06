import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  closeTestDatabase,
  initializeTestDatabase,
  resetDatabase,
  testPool,
} from "./setup";
import { getAdjacentSectors } from "@/server/repositories/supply-chain.repository";
import {
  getCompanyByCnpj,
  listCompanies,
  countCompaniesInSector,
} from "@/server/repositories/companies.repository";

beforeAll(initializeTestDatabase);
beforeEach(resetDatabase);
afterAll(closeTestDatabase);

describe("supply-chain repositories", () => {
  it("montante usa destino; jusante usa origem", async () => {
    await testPool.query(
      "INSERT INTO sectors (id,name,group_name) VALUES ('S01','Aço','Metais'),('S02','Peças','Metais')",
    );
    await testPool.query(
      "INSERT INTO supply_chain (origin_sector_id,destination_sector_id,intensity) VALUES ('S01','S02',0.75)",
    );

    expect(await getAdjacentSectors("S02", "upstream")).toEqual([
      { sectorId: "S01", name: "Aço", intensity: 0.75, companyCount: 0 },
    ]);
    expect(await getAdjacentSectors("S01", "downstream")).toEqual([
      { sectorId: "S02", name: "Peças", intensity: 0.75, companyCount: 0 },
    ]);
  });

  it("representa setor fornecedor e comprador nos dois papéis", async () => {
    await testPool.query(
      "INSERT INTO sectors (id,name,group_name) VALUES ('S01','Centro','A'),('S02','Duplo','B')",
    );
    await testPool.query(
      "INSERT INTO supply_chain (origin_sector_id,destination_sector_id,intensity) VALUES ('S02','S01',0.8),('S01','S02',0.6)",
    );

    expect((await getAdjacentSectors("S01", "upstream")).map((s) => s.sectorId)).toContain("S02");
    expect((await getAdjacentSectors("S01", "downstream")).map((s) => s.sectorId)).toContain("S02");
  });

  it("companyCount inclui empresas sem operações de comércio exterior", async () => {
    await testPool.query(
      "INSERT INTO sectors (id,name,group_name) VALUES ('S01','Centro','A')",
    );
    await testPool.query(
      `INSERT INTO companies (cnpj,legal_name,state,sector_id,size)
       VALUES ('99000001000195','A','PR','S01','A'),('99000001000196','B','PR','S01','A')`,
    );

    expect(await countCompaniesInSector("S01")).toBe(2);
    expect((await listCompanies()).map((company) => company.cnpj)).toEqual([
      "99000001000195",
      "99000001000196",
    ]);
  });

  it("retorna não encontrada para CNPJ inexistente", async () => {
    expect(await getCompanyByCnpj("99000001000999")).toBeNull();
  });
});