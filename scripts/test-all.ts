import fs from "fs";
import { buildCatalog, buildEntry, resolve } from "../src/engine/build";
import { edgeReport, triCount } from "../src/engine/mesh";

const root = "src/catalog";
const readJ = (p: string) => JSON.parse(fs.readFileSync(p, "utf8"));
const parts = fs.readdirSync(root + "/parts").map((f) => readJ(`${root}/parts/${f}`));
const tables = fs.readdirSync(root + "/tables").map((f) => readJ(`${root}/tables/${f}`));
const cat = buildCatalog({ parts, tables, materials: readJ(root + "/materials.json"), lists: readJ(root + "/lists.json"), categories: readJ(root + "/categories.json") });

let runs = 0, errs = 0, slow = 0;
const t00 = Date.now();
function run(id: string, vals: Record<string, any>, tag: string) {
  runs++;
  try {
    const def = cat.parts[id];
    const r = buildEntry(def, cat, vals, {}, "draft");
    const bb = r.bbox!;
    const prob: string[] = [];
    if (!(r.mass > 0)) prob.push("mass<=0");
    if (r.warnings.length) prob.push("warn:" + r.warnings[0]);
    if (r.ms > 4000) { slow++; prob.push(`slow ${r.ms.toFixed(0)}ms`); }
    const seen = new Set<any>();
    for (const ins of r.instances) {
      if (seen.has(ins.part)) continue;
      seen.add(ins.part);
      for (const b of ins.part.bodies) {
        if (triCount(b.mesh) === 0) prob.push(`empty ${b.name}`);
        const e = edgeReport(b.mesh);
        if (e.open > 60) prob.push(`open ${b.name}=${e.open}`);
        if (!(b.volume > 0)) prob.push(`vol ${b.name}`);
      }
    }
    if (prob.length) console.log(`! ${id} ${tag}: ${prob.join(" | ")} [${bb.max.map((v, i) => (v - bb.min[i]).toFixed(1)).join("x")}]`);
  } catch (e) {
    errs++;
    console.log(`ERR ${id} ${tag}: ${(e as Error).message.slice(0, 200)}`);
  }
}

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
console.log(`\n${runs} builds, ${errs} errors, ${slow} slow, ${((Date.now() - t00) / 1000).toFixed(0)} s`);
