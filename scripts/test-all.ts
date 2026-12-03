import fs from "node:fs";
import path from "node:path";
import { buildCatalog, buildEntry, type Quality } from "../src/engine/build";
import { createManifoldKernel } from "../src/engine/boolean/manifold";
import { catalogExitCode, validateBuild } from "../src/engine/validateBuild";
import { auditMesh } from "../src/engine/topology/audit";
import regressions from "../src/engine/topology/regressions.json";
import { catalogCases } from "./catalogCases";

const kernel = await createManifoldKernel();
const root = "src/catalog";
const readJ = (p: string) => JSON.parse(fs.readFileSync(p, "utf8"));
const cat = buildCatalog({
  parts: fs.readdirSync(root + "/parts").sort().map((f) => readJ(`${root}/parts/${f}`)),
  tables: fs.readdirSync(root + "/tables").sort().map((f) => readJ(`${root}/tables/${f}`)),
  materials: readJ(root + "/materials.json"), lists: readJ(root + "/lists.json"), categories: readJ(root + "/categories.json"),
});

const reportOnly = process.argv.includes("--report-only");
const selectedQuality = process.argv.find((a) => a.startsWith("--quality="))?.split("=")[1] ?? "draft";
if (!["draft", "standard", "fine", "all"].includes(selectedQuality)) throw new Error("--quality=draft|standard|fine|all");
const qualities: Quality[] = selectedQuality === "all" ? ["draft", "standard", "fine"] : [selectedQuality as Quality];
const tolerances = process.argv.includes("--tolerance-sweep") ? [0, 1e-6, 1e-5, 1e-4, 3e-4] : [0];
const output = process.argv.find((a) => a.startsWith("--json="))?.slice(7);
const reports: {
  id: string; values: Record<string, unknown>; tag: string; quality: Quality;
  findings: string[]; error?: string; ms: number;
  bodies: { part: string; body: string; audits: { toleranceMm: number; result: ReturnType<typeof auditMesh> }[] }[];
}[] = [];
let errs = 0, slow = 0, geometryFailures = 0;
const t0 = performance.now();
const cases = process.argv.includes("--regressions") ? regressions : catalogCases(cat);
for (const quality of qualities) {
  for (const test of cases) {
    const report: (typeof reports)[number] = { ...test, quality, findings: [], bodies: [], ms: 0 };
    const start = performance.now();
    try {
      const result = buildEntry(cat.parts[test.id], cat, test.values, {}, quality, kernel);
      report.findings = validateBuild(result);
      const seen = new Set();
      for (const instance of result.instances) {
        if (seen.has(instance.part)) continue;
        seen.add(instance.part);
        for (const body of instance.part.bodies) {
          report.bodies.push({
            part: instance.partId, body: body.name,
            audits: tolerances.map((toleranceMm) => ({ toleranceMm, result: auditMesh(body.mesh.pos, body.mesh.idx, toleranceMm) })),
          });
        }
      }
      if (result.ms > 4000) { slow++; console.log(`SLOW ${test.id} ${quality} ${test.tag}: ${result.ms.toFixed(0)}ms`); }
      if (report.findings.length) {
        geometryFailures++;
        console.log(`GEOMETRY ${test.id} ${quality} ${test.tag}: ${report.findings.join(" | ")}`);
      }
    } catch (e) {
      errs++;
      report.error = e instanceof Error ? e.message : String(e);
      console.error(`ERR ${test.id} ${quality} ${test.tag}: ${report.error}`);
    }
    report.ms = performance.now() - start;
    reports.push(report);
    if (reports.length % 50 === 0) console.log(`PROGRESS ${quality}: ${reports.length} builds`);
  }
}
const byPart = Object.fromEntries(Object.keys(cat.parts).sort().map((id) => {
  const rows = reports.filter((r) => r.id === id);
  return [id, { builds: rows.length, errors: rows.filter((r) => r.error).length, geometryFailures: rows.filter((r) => r.findings.length).length }];
}));
const summary = { builds: reports.length, errors: errs, geometryFailures, slow, seconds: (performance.now() - t0) / 1000 };
console.log(`\n${summary.builds} builds, ${errs} errors, ${geometryFailures} geometry failures, ${slow} slow, ${summary.seconds.toFixed(0)} s`);
if (output) {
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, JSON.stringify({ schemaVersion: "parts.lab.geometry-report/v1", units: "mm", kernel: kernel.id, qualities, tolerancesMm: tolerances, reportOnly, summary, byPart, cases: reports }, null, 2));
  console.log(`Structured report: ${output}`);
}
if (reportOnly) console.log("REPORT ONLY: geometry failures do not affect exit status; this is not a quality gate.");
process.exitCode = catalogExitCode(errs, geometryFailures, reportOnly);
