import { readdirSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { auditPassports } from "../src/catalog/passport";

// Offline, read-only audit: pin provenance in docs, never fetch/patch neighbor catalogs here.
const root = "src/catalog/parts";
const files = readdirSync(root).filter((file) => file.endsWith(".json")).sort();
const parts = files.map((file) => {
  try { return JSON.parse(readFileSync(join(root, file), "utf8")); }
  catch (error) { throw new Error(`${file}: ${error instanceof Error ? error.message : String(error)}`); }
});
const report = auditPassports(parts);
for (const [index, file] of files.entries()) {
  if (file !== `${parts[index].id}.json`) report.issues.push({ id: parts[index].id, severity: "error", message: `имя файла ${file} не совпадает с id` });
}
for (const issue of report.issues) console.log(`${issue.severity.toUpperCase()} ${issue.id}: ${issue.message}`);
const errors = report.issues.filter((issue) => issue.severity === "error").length;
console.log(`Passports: ${report.valid}/${report.total} valid, ${report.checked}/${report.total} with checked metadata, ${errors} errors. Not a certification audit.`);
const output = process.argv.find((arg) => arg.startsWith("--json="))?.slice(7);
if (output) { mkdirSync(dirname(output), { recursive: true }); writeFileSync(output, JSON.stringify(report, null, 2) + "\n"); }
process.exitCode = errors || (process.argv.includes("--require-checked") && report.checked !== report.total) ? 1 : 0;
