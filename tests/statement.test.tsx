import { expect, it } from "vitest";
import { pdf } from "@react-pdf/renderer";
import { CustomerStatement, KarigarStatement, registerFonts } from "@/lib/pdf/documents";
import { buildStatement } from "@/lib/pdf/statement";
import { REPORTS } from "@/lib/domain/reports";
import { seedDatabase } from "@/lib/domain/seed";

const today = "2026-06-15", db = seedDatabase(today);
const rec = (partyType: "customer" | "karigar", partyId: string, from = "2025-01-01") => ({ id: "s", number: "STM-1", partyType, partyId, from, to: today, createdAt: today, createdBy: "", asOfSeq: 1e6, shares: [] });

it("statement balances match the client's sample figures", () => {
  const c = buildStatement(db, rec("customer", db.customers[0].id)), k = buildStatement(db, rec("karigar", db.karigars[0].id));
  expect(c.summary[0].footer).toBe("11.000 g to be received from Ritesh");
  expect(k.summary[0].lines.map((l) => l.value)).toEqual(["Nil", "+ 20.000 g", "− 20.700 g", "0.700 g Cr", "0.700 g Cr"]);
  expect(k.notes[0]).toContain("awaiting verification");
});
it("a later start date moves earlier entries into the old balance", () => {
  const d = buildStatement(db, rec("customer", db.customers[0].id, "2026-06-01"));
  expect(d.summary[0].lines[0].value).toBe("21.000 g Dr");
  expect(d.summary[0].lines.at(-1)!.value).toBe("11.000 g Dr");
});
it("both templates render", async () => {
  registerFonts(`${process.cwd()}/public`);
  for (const el of [<CustomerStatement key="c" d={buildStatement(db, rec("customer", db.customers[3].id))} />, <KarigarStatement key="k" d={buildStatement(db, rec("karigar", db.karigars[1].id))} />]) expect((await pdf(el).toBlob()).size).toBeGreaterThan(5000);
}, 30000);
it("every report builds", () => { for (const r of REPORTS) expect(r.build(db, "2025-01-01", today).rows.length, r.id).toBeGreaterThan(0); });
