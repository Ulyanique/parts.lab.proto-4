import type { Catalog } from "../src/engine/build";
import { resolve } from "../src/engine/build";

export interface CatalogCase { id: string; values: Record<string, unknown>; tag: string }

/** Shared deterministic sweep; each quality level receives exactly the same cases. */
export function catalogCases(cat: Catalog): CatalogCase[] {
  const cases: CatalogCase[] = [];
  const run = (id: string, values: Record<string, unknown>, tag: string) => cases.push({ id, values, tag });
for (const id of Object.keys(cat.parts)) {
  const def = cat.parts[id];
  const base = resolve(def, cat, {}, {});
  if (def.table) {
    const key = def.table.key;
    for (const row of Object.keys(cat.tables[def.table.ref].rows)) {
      run(id, { [key]: row }, `row=${row}`);
      // длины: минимум и максимум
      const r = resolve(def, cat, { [key]: row }, {});
      const lp = r.params.find((p) => p.key === "l");
      if (lp?.options && lp.options.length > 1) {
        run(id, { [key]: row, l: lp.options[0].v }, `row=${row} lmin=${lp.options[0].v}`);
        run(id, { [key]: row, l: lp.options[lp.options.length - 1].v }, `row=${row} lmax=${lp.options[lp.options.length - 1].v}`);
      }
    }
  } else run(id, {}, "default");
  for (const p of base.params) {
    if (p.type === "select" && p.options && p.key !== def.table?.key && p.key !== "l" && p.options.length <= 12) {
      for (const o of p.options) run(id, { [p.key]: o.v }, `${p.key}=${o.v}`);
    }
  }
}
// шестерни — краевые случаи
for (const [m, z, beta, bore, x] of [[0.5, 8, 0, 3, 0], [1, 12, 0, 4, 0.4], [2, 41, 15, 12, 0], [3, 17, 0, 10, 0.5], [5, 120, 25, 40, 0], [12, 20, 30, 60, -0.3], [1.25, 90, 0, 20, 0]])
  run("gear_spur", { m, z, beta, bore, x }, `m${m} z${z} b${beta} d${bore} x${x}`);
for (const [d1, cs] of [[2, 1], [5, 1.78], [30, 2.62], [200, 5.33], [500, 6.99]]) run("iso3601", { d1, cs }, `d1=${d1} cs=${cs}`);
  return cases;
}
