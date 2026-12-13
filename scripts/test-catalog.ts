import fs from "fs";
import { createManifoldKernel } from "../src/engine/boolean/manifold";
import { buildCatalog, buildEntry } from "../src/engine/build";
import { edgeReport, triCount } from "../src/engine/mesh";

const kernel = await createManifoldKernel();
const root = "src/catalog";
const readJ = (p: string) => JSON.parse(fs.readFileSync(p, "utf8"));
const parts = fs.readdirSync(root + "/parts").map((f) => readJ(`${root}/parts/${f}`));
const tables = fs.readdirSync(root + "/tables").map((f) => readJ(`${root}/tables/${f}`));
const cat = buildCatalog({ parts, tables, materials: readJ(root + "/materials.json"), lists: readJ(root + "/lists.json"), categories: readJ(root + "/categories.json") });

const only = process.argv[2];
const overrides: Record<string, any> = process.argv[3] ? JSON.parse(process.argv[3]) : {};
const quality = (process.argv[4] as any) || "standard";
for (const id of Object.keys(cat.parts)) {
  if (only && only !== "all" && only !== id) continue;
  const def = cat.parts[id];
  try {
    const r = buildEntry(def, cat, overrides, {}, quality, kernel);
    const bb = r.bbox!;
    const sz = bb.max.map((v, i) => (v - bb.min[i]).toFixed(2)).join(" × ");
    console.log(`\n${id.padEnd(14)} ${r.resolved.designation}`);
    console.log(`   ${r.ms.toFixed(0)} ms, ${r.triangles} tris, mass ${r.mass.toFixed(3)} g, vol ${r.volume.toFixed(1)} mm3, bbox ${sz}, warn: ${r.warnings.join("; ") || "-"}`);
    const seen = new Set<any>();
    for (const ins of r.instances) {
      if (seen.has(ins.part)) continue;
      seen.add(ins.part);
      for (const b of ins.part.bodies) {
        const e = edgeReport(b.mesh);
        console.log(`   - ${ins.name} / ${b.name}: ${triCount(b.mesh)} tris, vol ${b.volume.toFixed(1)}, ${b.mass.toFixed(3)} g [${b.material}] open=${e.open} nonman=${e.nonManifold}`);
      }
    }
  } catch (e) {
    console.log(`\n${id}: ERROR ${(e as Error).stack?.split("\n").slice(0, 3).join(" | ")}`);
  }
}
