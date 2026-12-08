import assert from "node:assert/strict";
import test from "node:test";
import { adminCsv, adminFilters, adminListUrl } from "../src/lib/admin.ts";

test("validates filters and keeps purchaser search out of generated URLs", () => {
  const filters = adminFilters("orders", "  koper@example.com ", "paid", "2");
  assert.deepEqual(filters, { search: "koper@example.com", status: "paid", page: 2 });
  assert.equal(adminListUrl("/admin/orders", filters, filters.page), "/admin/orders?status=paid&page=2");
  assert.deepEqual(adminFilters("tickets", ["duplicate", "key"], "paid", "-5"), { search: "", status: null, page: 1 });
  assert.equal(adminFilters("orders", "x".repeat(300), "__proto__", "0").search.length, 100);
});

test("CSV quotes separators, keeps UTF-8 and neutralizes spreadsheet formulas", () => {
  const csv = adminCsv([["Naam", "Ticket"], ['Élodie;"L&D"', "NNM-0024"], ["=1+1", "  @SOM(1;2)"], ["\t+1", "＋3"]]);
  assert.ok(csv.startsWith("\ufeff"));
  assert.ok(csv.includes('"Élodie;""L&D""";"NNM-0024"'));
  assert.ok(csv.includes(`"'=1+1";"'  @SOM(1;2)"`));
  assert.ok(csv.includes(`"'\t+1";"'＋3"`));
});
