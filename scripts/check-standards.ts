import { readFileSync, existsSync, writeFileSync } from "node:fs";
import Ajv from "ajv";
import manifestSchema from "../standards/schemas/ecosystem.schema.json";
import manifest from "../standards/ecosystem.json";
import tokens from "../standards/ui.tokens.json";
import materials from "../src/catalog/materials.json";
import type { MaterialDef } from "../src/engine/build";
import { packPartsMaterial, parseMaterialPackage, unpackPartsMaterial } from "../src/interop/material";
import { inspectAppearance } from "../src/interop/appearanceBridge";
import { tokenCss } from "./standards/tokens";

// Offline contract gate: never fetch or write neighboring repositories.
const ensure = (ok: unknown, message: string) => { if (!ok) throw new Error(`[standards] ${message}`); };
const validate = new Ajv({ strict: false }).compile(manifestSchema);
ensure(validate(manifest), JSON.stringify(validate.errors));
ensure(new Set(manifest.projects.map((p) => p.id)).size === manifest.projects.length, "duplicate project IDs");
ensure(new Set(manifest.projects.map((p) => p.repository)).size === manifest.projects.length, "duplicate repositories");
ensure(manifest.projects.some((p) => p.id === manifest.local.project), "local project must exist");
ensure(new Set(manifest.local.profiles.map((p) => p.id)).size === manifest.local.profiles.length, "duplicate profiles");
for (const profile of manifest.local.profiles) for (const path of profile.evidence) ensure(existsSync(path), `missing evidence: ${path}`);
const css = tokenCss();
if (process.argv.includes("--write-tokens")) writeFileSync("standards/ui.tokens.css", css);
ensure(readFileSync("standards/ui.tokens.css", "utf8") === css, "generated tokens are stale; run npm run standards:tokens");
const responsive = readFileSync("src/ui/layout/responsive.css", "utf8");
ensure(responsive.includes(`width < ${tokens.layout.compactBelowPx}px`) && [...responsive.matchAll(/width\s*(?:<|>=)\s*(\d+)px/g)].every((m) => Number(m[1]) === tokens.layout.compactBelowPx), "responsive breakpoint drift");
ensure(responsive.includes("var(--lab-touch-min)"), "responsive touch target token unused");
ensure(readFileSync("src/index.css", "utf8").includes('"../standards/ui.tokens.css"'), "shared tokens not imported");
for (const [id, def] of Object.entries(materials)) {
  const pkg = packPartsMaterial(id, def as MaterialDef);
  const back = unpackPartsMaterial(JSON.stringify(pkg));
  ensure(JSON.stringify(back.definition) === JSON.stringify(def), `${id}: native material round-trip changed data`);
}
for (const file of ["parts-material.json", "matgen-graph.json", "procmat-graph.json"]) parseMaterialPackage(readFileSync(`standards/examples/${file}`, "utf8"));
for (const file of ["matgen-plastic", "procmat-bubble", "procmat-carpaint"]) {
  const report = inspectAppearance(readFileSync(`standards/fixtures/material-bridge/${file}.json`, "utf8"));
  ensure(report.status === "partial" && report.source.source.revision, `${file}: missing partial status/source SHA`);
}
console.log(`Standards candidate ${manifest.standardVersion}: ${manifest.projects.length} projects, ${manifest.local.profiles.length} local profiles, ${Object.keys(materials).length} native material round-trips, 3 exchange examples, 3 actual-source partial appearance fixtures, UI token/breakpoint checks passed. This is not ecosystem-wide conformance.`);
