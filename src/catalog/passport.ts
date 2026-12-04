import { Ajv2020 } from "ajv/dist/2020";
import schema from "../../schemas/part-passport.schema.json";
import type { PartDef } from "../engine/build";
import type { PartPassport, StandardRef } from "../engine/passport";

const validate = new Ajv2020({ allErrors: true, strict: false }).compile<PartPassport>(schema);
export const PASSPORT_SCHEMA_ID = schema.$id;
const standardCode = new RegExp(schema.properties.standards.items.properties.code.pattern);

/** Preserve old labels; do not turn series codes into standards or assert equivalence. */
export function passportFromDesignations(designations: readonly string[]): Pick<PartPassport, "standards" | "notes"> {
  const standards: StandardRef[] = [], notes: string[] = [];
  for (const raw of designations) {
    const code = raw.trim();
    if (!standardCode.test(code) || standards.some((ref) => ref.code === code)) { notes.push(raw); continue; }
    standards.push({ code, rel: standards.length ? "≈" : "осн." });
  }
  return { standards, notes };
}

/** Backwards-compatible sandbox input; explicit passports are never overwritten. */
export function migrateLegacyPassport(def: PartDef): PartDef {
  if (def.standards !== undefined) return def;
  const passport = passportFromDesignations(def.designations);
  return {
    ...def,
    standards: passport.standards,
    notes: def.notes !== undefined && !Array.isArray(def.notes)
      ? def.notes
      : [...(def.notes ?? []), ...(passport.notes ?? []), "Паспорт перенесён из строковых обозначений; сверка с изданием стандарта не выполнялась."],
  };
}

/** Schema is portable; uniqueness, primary relation and calendar date are semantic rules. */
export function passportErrors(value: unknown): string[] {
  if (!validate(value)) return (validate.errors ?? []).map((error) => `${error.instancePath || "/"}: ${error.message}`);
  const passport = value as PartPassport;
  const errors: string[] = [];
  if (passport.standards.filter((ref) => ref.rel === "осн.").length !== 1) errors.push("/standards: требуется ровно один основной стандарт");
  const seen = new Set<string>();
  for (const [index, ref] of passport.standards.entries()) {
    if (seen.has(ref.code)) errors.push(`/standards/${index}/code: повтор стандарта ${ref.code}`);
    seen.add(ref.code);
    if (ref.note !== undefined && !ref.note.trim()) errors.push(`/standards/${index}/note: требуется непустое примечание`);
  }
  if (passport.checked) {
    const { date, source } = passport.checked;
    const parsed = new Date(`${date}T00:00:00.000Z`);
    if (!Number.isFinite(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== date) errors.push("/checked/date: несуществующая календарная дата");
    if (!source.trim()) errors.push("/checked/source: требуется источник сверки");
  }
  return errors;
}

export interface PassportAudit {
  schema: "parts.lab.passport-audit/v1";
  total: number;
  valid: number;
  checked: number;
  issues: { id: string; severity: "error" | "warning"; message: string }[];
}

/** Metadata only: never compare/correct dimensional tables or certify numeric accuracy. */
export function auditPassports(parts: readonly unknown[]): PassportAudit {
  const report: PassportAudit = { schema: "parts.lab.passport-audit/v1", total: parts.length, valid: 0, checked: 0, issues: [] };
  const ids = new Set<string>();
  for (const part of parts) {
    const id = typeof part === "object" && part && "id" in part && typeof part.id === "string" ? part.id : "(missing id)";
    const errors = passportErrors(part);
    if (ids.has(id)) errors.push("/id: повтор идентификатора");
    ids.add(id);
    for (const message of errors) report.issues.push({ id, severity: "error", message });
    if (errors.length) continue;
    report.valid++;
    if ((part as PartPassport).checked) report.checked++;
    else report.issues.push({ id, severity: "warning", message: "нет checked: сверка с конкретным изданием стандарта не подтверждена" });
  }
  return report;
}
