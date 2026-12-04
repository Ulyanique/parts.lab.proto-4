import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { catalog } from "../../catalog";
import { packPartsMaterial, parseMaterialPackage, unpackPartsMaterial } from "../material";

const example = (name: string) => readFileSync(`standards/examples/${name}.json`, "utf8");
const sample = () => JSON.parse(example("parts-material"));

describe("lab.material/1 candidate contract", () => {
  it.each(Object.entries(catalog.materials))("%s: preserves native material/physics/micro exactly and does not mutate inputs", (id, def) => {
    const before = structuredClone(def);
    const pkg = packPartsMaterial(id, def);
    expect(pkg.engineering!.densityKgM3).toBe(def.density);
    expect(pkg.appearance!.baseColor).toBe(def.color);
    expect(unpackPartsMaterial(JSON.stringify(pkg))).toEqual({ id, definition: def });
    expect(def).toEqual(before);
    pkg.native!.document.name = "Detached copy";
    expect(def.name).toBe(before.name);
  });

  it("preserves appearance-only materials without inventing engineering density", () => {
    const pkg = parseMaterialPackage(JSON.stringify({ schema: "lab.material/1", id: "visual", name: "Visual only", source: { project: "mat-2" }, appearance: { baseColor: "#aaaaaa", roughness: 0.3, metalness: 1 } }));
    expect(pkg.engineering).toBeUndefined();
    expect(() => unpackPartsMaterial(JSON.stringify(pkg))).toThrow(/adapter required/);
  });

  it.each(["matgen", "procmat"])("archives %s without evaluating, normalizing or claiming to convert its opaque graph", (dialect) => {
    const text = example(`${dialect}-graph`), pkg = parseMaterialPackage(text);
    expect(pkg.native!.dialect).toBe(`${dialect}/graph`);
    expect(pkg).toEqual(JSON.parse(text));
    expect(pkg.engineering).toBeUndefined();
    expect(() => unpackPartsMaterial(text)).toThrow(/adapter required/);
  });

  it("never infers dialect from the ambiguous procmat/1 schema", () => {
    const a = parseMaterialPackage(example("matgen-graph")), b = parseMaterialPackage(example("procmat-graph"));
    expect(a.native!.document.schema).toBe(b.native!.document.schema);
    const missing = JSON.parse(example("matgen-graph")); delete missing.native.dialect;
    expect(() => parseMaterialPackage(JSON.stringify(missing))).toThrow(/dialect/);
    expect(() => parseMaterialPackage(JSON.stringify({ ...missing, schema: "procmat/1" }))).toThrow();
  });

  it.each([
    ["unknown schema", (p: ReturnType<typeof sample>) => { p.schema = "lab.material/2"; }],
    ["unknown dialect", (p: ReturnType<typeof sample>) => { p.native.dialect = "guessed"; }],
    ["unknown dialect version", (p: ReturnType<typeof sample>) => { p.native.version = 2; }],
    ["negative density", (p: ReturnType<typeof sample>) => { p.engineering.densityKgM3 = -1; }],
    ["invalid color", (p: ReturnType<typeof sample>) => { p.appearance.baseColor = "red"; }],
    ["roughness range", (p: ReturnType<typeof sample>) => { p.appearance.roughness = 1.1; }],
    ["unexpected global field", (p: ReturnType<typeof sample>) => { p.density = 7.85; }],
    ["unlabeled density unit", (p: ReturnType<typeof sample>) => { p.engineering = { density: 7.85 }; }],
    ["native type", (p: ReturnType<typeof sample>) => { p.native.document.micro = "anything"; }],
    ["film range", (p: ReturnType<typeof sample>) => { p.appearance.iridescenceThicknessNm = [420, 300]; }],
    ["malformed revision", (p: ReturnType<typeof sample>) => { p.source.revision = "latest"; }],
  ])("rejects %s", (_, change) => {
    const pkg = sample(); change(pkg);
    expect(() => parseMaterialPackage(JSON.stringify(pkg))).toThrow(/material exchange/);
  });

  it.each(["appearance", "engineering", "name"])("rejects conflicting native/portable %s when adapting to PARTGEN", (key) => {
    const pkg = sample();
    if (key === "appearance") pkg.appearance.roughness = 0.6;
    else if (key === "engineering") pkg.engineering.densityKgM3 = 7.85;
    else pkg.name = "Different";
    expect(() => unpackPartsMaterial(JSON.stringify(pkg))).toThrow(/mismatch/);
  });

  it("treats object key order as irrelevant, but not a lost portable property", () => {
    const pkg = sample(); pkg.appearance = Object.fromEntries(Object.entries(pkg.appearance).reverse());
    expect(unpackPartsMaterial(JSON.stringify(pkg)).definition.density).toBe(7850);
    delete pkg.appearance.iridescence;
    expect(() => unpackPartsMaterial(JSON.stringify(pkg))).toThrow(/mismatch/);
  });

  it("bounds imports and rejects unsafe/non-finite nested data without code execution", () => {
    expect(() => parseMaterialPackage(" ".repeat(500001))).toThrow(/500 KB/);
    expect(() => parseMaterialPackage('{"number":1e999}')).toThrow(/non-finite/);
    expect(() => parseMaterialPackage('{"__proto__":{"polluted":true}}')).toThrow(/unsafe key/);
    expect(() => parseMaterialPackage('{"x":'.repeat(60) + "0" + "}".repeat(60))).toThrow(/structure limit/);
    expect(() => parseMaterialPackage(JSON.stringify(Array(50001).fill(0)))).toThrow(/structure limit/);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});
