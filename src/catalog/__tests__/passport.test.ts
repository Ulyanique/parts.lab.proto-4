import { describe, expect, it } from "vitest";
import { catalog } from "../index";
import { auditPassports, migrateLegacyPassport, passportErrors, passportFromDesignations, PASSPORT_SCHEMA_ID } from "../passport";
import { parsePartJson } from "../validate";
import { buildCatalog } from "../../engine/build";
import { toJSON } from "../../export/exporters";
import { buildEntry } from "../../engine/build";

const valid = () => ({ id: "sample", standards: [{ code: "ISO 4017", rel: "осн." }], notes: [] });

describe("shared parts.lab passport", () => {
  it("uses the shared schema identifier and accepts all raw/resolved catalog passports without checked claims", () => {
    expect(PASSPORT_SCHEMA_ID).toBe("https://parts.lab/schemas/part-passport/v1.json");
    const raw = Object.values(import.meta.glob("../parts/*.json", { eager: true, import: "default" }));
    for (const part of [...raw, ...Object.values(catalog.parts)]) expect(passportErrors(part)).toEqual([]);
    const report = auditPassports(raw);
    expect(report.total).toBe(26);
    expect(report.valid).toBe(26);
    expect(report.checked).toBe(0);
    expect(report.issues).toHaveLength(26);
    expect(report.issues.every((issue) => issue.severity === "warning")).toBe(true);
  });

  it.each(["ISO 4014:2022", "ГОСТ 7798-70", "DIN 6885-1 A", "DIN EN ISO 4762", "ГОСТ Р ИСО 4762-2012"]) (
    "accepts shared-schema standard codes: %s", (code) => {
      const errors = passportErrors({ ...valid(), standards: [{ code, rel: "осн." }] });
      expect(errors).toEqual([]);
    },
  );

  it.each([
    {}, { ...valid(), standards: [] }, { ...valid(), standards: [{ code: "ASME B18.3", rel: "осн." }] }, { ...valid(), standards: [{ code: "ISO 4017 (≈)", rel: "осн." }] },
    { ...valid(), standards: [{ code: "Каталожная деталь", rel: "осн." }] },
    { ...valid(), standards: [{ code: "ISO 4017", rel: "reference" }] },
    { ...valid(), checked: { source: "ISO 4017" } },
  ])("rejects malformed schema data: %j", (value) => expect(passportErrors(value).length).toBeGreaterThan(0));

  it("enforces semantic constraints not covered by the shared JSON Schema", () => {
    expect(passportErrors({ ...valid(), standards: [{ code: "ISO 4017", rel: "≈" }] }).join()).toContain("ровно один");
    expect(passportErrors({ ...valid(), standards: [...valid().standards, { code: "DIN 933", rel: "осн." }] }).join()).toContain("ровно один");
    expect(passportErrors({ ...valid(), standards: [...valid().standards, { code: "ISO 4017", rel: "≈" }] }).join()).toContain("повтор стандарта");
    expect(passportErrors({ ...valid(), checked: { date: "2026-02-30", source: "ISO 4017:2022" } }).join()).toContain("календарная дата");
    expect(passportErrors({ ...valid(), checked: { date: "2026-12-03", source: "  " } }).join()).toContain("источник");
    expect(passportErrors({ ...valid(), checked: { date: "2024-02-29", source: "ISO 4017:2022", manual: "test fixture only" } })).toEqual([]);
  });

  it("migrates legacy labels conservatively without losing series or claiming equality/checks", () => {
    const result = passportFromDesignations(["ISO 15", "ГОСТ 8338-75", "6000 / 6200 / 6300", "ISO 15"]);
    expect(result.standards).toEqual([{ code: "ISO 15", rel: "осн." }, { code: "ГОСТ 8338-75", rel: "≈" }]);
    expect(result.notes).toEqual(["6000 / 6200 / 6300", "ISO 15"]);
    const { standards: _standards, notes: _notes, ...legacy } = catalog.parts.iso7089;
    const copy = structuredClone(legacy);
    const migrated = migrateLegacyPassport(legacy);
    expect(migrated.checked).toBeUndefined();
    expect(migrated.designations).toEqual(legacy.designations);
    expect(legacy).toEqual(copy);
    expect(passportErrors(migrated)).toEqual([]);
    expect(migrateLegacyPassport(migrated)).toBe(migrated);
  });

  it("validates passports in the JSON editor, preserving compatible legacy inputs", () => {
    const def = catalog.parts.iso7089;
    const { standards: _standards, ...legacy } = def;
    const migrated = parsePartJson(JSON.stringify(legacy), catalog, def.id);
    expect(passportErrors(migrated)).toEqual([]);
    expect(() => parsePartJson(JSON.stringify({ ...def, standards: [] }), catalog, def.id)).toThrow("/standards");
    expect(() => parsePartJson(JSON.stringify({ ...def, checked: { date: "2026-02-30", source: "test" } }), catalog, def.id)).toThrow("/checked/date");
  });

  it("does not inherit a base part's verification/passport across identity changes", () => {
    const base = { ...catalog.parts.iso7089, checked: { date: "2026-12-03", source: "test fixture, not a real verification" } };
    const cat = buildCatalog({ parts: [base, { id: "child", extends: base.id }], tables: [], materials: {}, lists: {}, categories: [] });
    expect(cat.parts.child.standards).toBeUndefined();
    expect(cat.parts.child.checked).toBeUndefined();
    expect(cat.parts.child.notes).toBeUndefined();
    expect(cat.parts.child.bodies).toEqual(base.bodies);
    const explicit = buildCatalog({ parts: [base, { ...valid(), id: "child", extends: base.id }], tables: [], materials: {}, lists: {}, categories: [] });
    expect(explicit.parts.child.standards).toEqual(valid().standards);
    expect(explicit.parts.child.checked).toBeUndefined();
    const partial = buildCatalog({ parts: [base, { id: "partial", extends: base.id, standards: valid().standards, checked: { date: "2026-12-03" } }], tables: [], materials: {}, lists: {}, categories: [] });
    expect(partial.parts.partial.checked).toEqual({ date: "2026-12-03" });
    expect(passportErrors(partial.parts.partial).join()).toContain("source");
  });

  it("reports duplicate ids and never counts invalid checked metadata as verification", () => {
    const report = auditPassports([valid(), valid(), { ...valid(), id: "bad", checked: { date: "2026-02-30", source: "test" } }]);
    expect(report.valid).toBe(1);
    expect(report.checked).toBe(0);
    expect(report.issues.filter((issue) => issue.severity === "error")).toHaveLength(2);
  });

  it("exports the shared passport additively without breaking the old standards string list", async () => {
    const def = catalog.parts.iso7089;
    const result = buildEntry(def, catalog, {}, {}, "draft");
    const output = JSON.parse(await toJSON(result, def, catalog).text());
    expect(output.standards).toEqual(def.designations);
    expect(passportErrors(output.passport)).toEqual([]);
    expect(output.passport.checked).toBeUndefined();
    expect(output.definition.standards).toEqual(def.standards);
  });
});
