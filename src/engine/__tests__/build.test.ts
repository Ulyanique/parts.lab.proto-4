import { describe, expect, it } from "vitest";
import { buildCatalog, buildEntry, Catalog, PartDef, resolve } from "../build";
import { geometryDependsOnMaterials, reapplyMaterials } from "../recolor";

function makeTestCatalog(): Catalog {
  const basePart: PartDef = {
    id: "base_cyl",
    kind: "part",
    category: "test",
    name: { ru: "Цилиндр", en: "Cylinder" },
    designations: ["TEST-1"],
    params: {
      d: { label: "Диаметр", type: "number", min: 2, max: 100, default: 10 },
      h: { label: "Высота", type: "number", min: 2, max: 100, default: 20 },
    },
    slots: {
      main: { label: "Материал", options: ["steel", "alu"], default: "steel" },
    },
    designation: "Цилиндр Ø{d}×{h}",
    bodies: [
      {
        name: "Тело",
        material: "main",
        solid: {
          type: "extrude",
          z0: 0,
          z1: "h",
          shape: { type: "circle", d: "d" },
        },
      },
    ],
  };

  const extendedPart: PartDef = {
    id: "tall_cyl",
    extends: "base_cyl",
    kind: "part",
    category: "test",
    name: { ru: "Высокий цилиндр", en: "Tall Cylinder" },
    designations: ["TEST-2"],
    params: {
      h: { default: 40 },
    },
  };

  return buildCatalog({
    parts: [basePart, extendedPart],
    tables: [],
    materials: {
      steel: { name: "Сталь", color: "#888888", metalness: 0.9, roughness: 0.3, density: 7850 },
      alu: { name: "Алюминий", color: "#cccccc", metalness: 0.9, roughness: 0.25, density: 2700 },
    },
    lists: {},
    categories: [{ id: "test", name: "Тест" }],
  });
}

describe("engine/build & engine/recolor", () => {
  it("resolves inheritance via extends", () => {
    const cat = makeTestCatalog();
    const r = resolve(cat.parts["tall_cyl"], cat, {}, {});
    expect(r.values.d).toBe(10);
    expect(r.values.h).toBe(40);
    expect(r.designation).toBe("Цилиндр Ø10×40");
  });

  it("detects cyclic extends", () => {
    expect(() =>
      buildCatalog({
        parts: [
          { id: "a", extends: "b" },
          { id: "b", extends: "a" },
        ],
        tables: [],
        materials: {},
        lists: {},
        categories: [],
      }),
    ).toThrow(/циклическая/);
  });

  it("builds geometry and reapplies materials without rebuilding meshes", () => {
    const cat = makeTestCatalog();
    const def = cat.parts["base_cyl"];
    const built = buildEntry(def, cat, {}, { main: "steel" }, "draft");

    const expectedVol = Math.PI * 5 * 5 * 20;
    expect(built.volume).toBeGreaterThan(expectedVol * 0.95);
    expect(built.volume).toBeLessThan(expectedVol * 1.05);
    expect(geometryDependsOnMaterials(def)).toBe(false);

    const recolored = reapplyMaterials(built, def, cat, {}, { main: "alu" });
    expect(recolored).not.toBeNull();
    expect(recolored!.instances[0].part.bodies[0].material).toBe("alu");
    // Same underlying mesh reference reused (no geometry rebuild)
    expect(recolored!.instances[0].part.bodies[0].mesh).toBe(built.instances[0].part.bodies[0].mesh);
    // Mass scales proportionally to density (2700 / 7850)
    expect(recolored!.mass / built.mass).toBeCloseTo(2700 / 7850, 4);
  });
});
