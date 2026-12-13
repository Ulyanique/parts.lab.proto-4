import { describe, expect, it } from "vitest";
import { catalog } from "../../catalog";
import { inspectAppearance, appearanceCatalog } from "../appearanceBridge";
import plastic from "../../../standards/fixtures/material-bridge/matgen-plastic.json";
import bubble from "../../../standards/fixtures/material-bridge/procmat-bubble.json";
import carpaint from "../../../standards/fixtures/material-bridge/procmat-carpaint.json";

const inspect = (p: unknown) => inspectAppearance(JSON.stringify(p));
const codes = (p: unknown) => inspect(p).diagnostics.map((d) => `${d.code}:${d.path}`);
const graph = (matgen = false) => ({ schema: "lab.material/1", id: "test", name: "Test", source: { project: "external" }, native: {
  dialect: matgen ? "matgen/graph" : "procmat/graph", version: 1, document: { schema: "procmat/1", id: "test", name: "Test", ...(matgen ? { phys: {} } : {}), nodes: [{ id: "out", type: "output", params: {}, ...(matgen ? { inputs: {} } : { in: {} }) }] },
} });

describe("LABS constant appearance bridge (not a graph compiler)", () => {
  it("extracts actual matgen plastic color/physical factors, but not procedural roughness", () => {
    const b = inspect(plastic);
    expect(b.patch).toEqual({ color: "#d11d2a", metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.05, iridescence: 0, iridescenceIOR: 1.3, iridescenceThickness: [100, 400] });
    expect(b.source).toEqual(plastic);
    expect(codes(plastic)).toContain("procedural-channel:output.roughness");
    expect(b.status).toBe("partial");
  });
  it("extracts actual procmat bubble constants/film, explicitly drops transparency/height", () => {
    const b = inspect(bubble);
    expect(b.patch).toMatchObject({ color: "#ffffff", roughness: 0, metalness: 0, iridescence: 1, iridescenceIOR: 1.33, iridescenceThickness: [200, 800] });
    expect(b.patch).not.toHaveProperty("transmission");
    expect(b.diagnostics.find((d) => d.code === "unsupported-data")!.message).toContain("transmission");
  });
  it("never substitutes inactive output params for a procedural wire (real carpaint)", () => {
    const p = structuredClone(carpaint); Object.assign(p.native.document.nodes.at(-1)!.params, { baseColor: "#ff0000", roughness: 0.1, metalness: 1 });
    const b = inspect(p);
    expect(b.patch).not.toHaveProperty("color"); expect(b.patch).not.toHaveProperty("roughness"); expect(b.patch).not.toHaveProperty("metalness");
    expect(b.patch.clearcoat).toBe(1);
    expect(codes(p)).toContain("procedural-channel:output.baseColor");
  });
  it.each([plastic, bubble, carpaint])("$id: only changes display definitions, preserves engineering/catalog/geometry identity", (p) => {
    const before = JSON.stringify(catalog.materials), b = inspect(p);
    // Даже подмена patch не может переписать density/name/family вне whitelist.
    Object.assign(b.patch, { density: 1, name: "Pretend alloy", color: "#123456" });
    const display = appearanceCatalog(catalog, "zinc_yellow", b);
    expect(display.materials.zinc_yellow.density).toBe(catalog.materials.zinc_yellow.density);
    expect(display.materials.zinc_yellow.name).toBe(catalog.materials.zinc_yellow.name);
    expect(display.materials.zinc_yellow.color).not.toBe("#123456");
    expect(display.materials.zinc_yellow.roughness).toBe(inspect(p).patch.roughness ?? catalog.materials.zinc_yellow.roughness);
    expect(display.materials.zinc_yellow.micro).toBe("none"); expect(display.materials.zinc_yellow.cover).toBe(1);
    expect(display.parts).toBe(catalog.parts); expect(display.tables).toBe(catalog.tables);
    expect(display.materials.brass).toBe(catalog.materials.brass);
    expect(JSON.stringify(catalog.materials)).toBe(before);
  });
  it("ignores even explicit external density and conflicts in portable factors", () => {
    const p = graph(); Object.assign(p.native.document.nodes[0].params, { density: 19_300 });
    Object.assign(p, { engineering: { densityKgM3: 19_300 }, appearance: { baseColor: "#00ff00", roughness: 0.9, metalness: 1 } });
    const b = inspect(p), display = appearanceCatalog(catalog, "zinc_yellow", b);
    expect(display.materials.zinc_yellow.density).toBe(7850);
    expect(b.patch.color).toBe("#808080"); expect(codes(p)).toContain("envelope-metadata-ignored:envelope");
  });
  it.each([true, false])("%s dialect: resolves only explicit constant nodes with the correct port", (matgen) => {
    const p = graph(matgen);
    const out = p.native.document.nodes[0];
    const inputs = "inputs" in out ? out.inputs : out.in;
    const nodes: unknown[] = p.native.document.nodes;
    nodes.unshift({ id: "c", type: matgen ? "color" : "input.color", params: { color: "#aabbcc" }, ...(matgen ? { inputs: {} } : { in: {} }) });
    Object.assign(inputs, matgen ? { color: { node: "c", out: "color" } } : { baseColor: "c.color" });
    expect(inspect(p).patch.color).toBe("#aabbcc");
    Object.assign(inputs, matgen ? { color: { node: "c", out: "wrong" } } : { baseColor: "c.wrong" });
    expect(inspect(p).patch).not.toHaveProperty("color");
  });
  it("rejects bare ambiguous procmat/1 and requires explicit source/dialect/version", () => {
    expect(() => inspect(plastic.native.document)).toThrow();
    const p = graph(); p.native.dialect = "guessed"; expect(() => inspect(p)).toThrow();
  });
  it.each([
    ["duplicate IDs", (p: any) => p.native.document.nodes.push(p.native.document.nodes[0])],
    ["no output", (p: any) => p.native.document.nodes[0].type = "noise"],
    ["multiple outputs", (p: any) => p.native.document.nodes.push({ id: "out2", type: "output" })],
    ["missing node", (p: any) => p.native.document.nodes[0].in.baseColor = "missing.color"],
    ["cycle", (p: any) => p.native.document.nodes[0].in.baseColor = "out.color"],
    ["mixed dialect", (p: any) => p.native.document.nodes[0].inputs = {}],
    ["wrong identity", (p: any) => p.native.document.id = "other"],
    ["malformed links", (p: any) => p.native.document.nodes[0].in.baseColor = 2],
    ["params array", (p: any) => p.native.document.nodes[0].params = []],
    ["roughness bounds", (p: any) => p.native.document.nodes[0].params.roughness = 1.1],
    ["negative film", (p: any) => p.native.document.nodes[0].params.iridMin = -1],
    ["reversed film", (p: any) => Object.assign(p.native.document.nodes[0].params, { iridMin: 500, iridMax: 200 })],
    ["invalid color", (p: any) => p.native.document.nodes[0].params.baseColor = "red"],
    ["oversized graph", (p: any) => p.native.document.nodes = Array.from({ length: 513 }, (_, i) => ({ id: `n${i}`, type: "noise" }))],
  ])("rejects %s before applying anything", (_, mutate) => {
    const p = graph(); mutate(p); expect(() => inspect(p)).toThrow(/LABS bridge/);
  });
  it("requires matgen phys and rejects unsafe keys at the existing import boundary", () => {
    const p: any = graph(true); delete p.native.document.phys;
    expect(() => inspect(p)).toThrow(/phys/);
    expect(() => inspectAppearance('{"constructor":{}}')).toThrow(/unsafe key/);
    expect(() => inspectAppearance(" ".repeat(500001))).toThrow(/500 KB/);
    expect(() => appearanceCatalog(catalog, "unknown", inspect(plastic))).toThrow(/неизвестный/);
  });
});

describe("explicit raw graph import", () => {
  it.each([[plastic, "matgen/graph"], [bubble, "procmat/graph"]] as const)("wraps real $0.id graph only with explicit $1 dialect and no invented source revision", (pkg, dialect) => {
    const text = JSON.stringify(pkg.native.document);
    const b = inspectAppearance(text, dialect);
    expect(b.patch).toEqual(inspect(pkg).patch);
    expect(b.source.native!.document).toEqual(pkg.native.document);
    expect(b.source.source).toEqual({ project: "external" });
    expect(() => inspectAppearance(text)).toThrow();
    expect(() => inspectAppearance(text, dialect === "matgen/graph" ? "procmat/graph" : "matgen/graph")).toThrow();
  });
  it("does not bypass the existing bounds or unsafe-key validation for raw graphs", () => {
    expect(() => inspectAppearance(" ".repeat(500001), "matgen/graph")).toThrow(/500 KB/);
    expect(() => inspectAppearance('{"prototype":{}}', "procmat/graph")).toThrow(/unsafe key/);
  });
});
