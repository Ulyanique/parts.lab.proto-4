import { describe, expect, it } from "vitest";
import { buildCatalog, buildEntry } from "../../engine/build";
import { filterBuildResult } from "../filter";

describe("export/filter", () => {
  const cat = buildCatalog({
    parts: [
      {
        id: "cube",
        kind: "part",
        category: "test",
        name: { ru: "Куб", en: "Cube" },
        designations: ["C1"],
        bodies: [
          {
            name: "Тело",
            material: "steel",
            solid: { type: "extrude", z0: 0, z1: 10, shape: { type: "rect", w: 10, h: 10 } },
          },
        ],
      },
      {
        id: "pair",
        kind: "assembly",
        category: "test",
        name: { ru: "Пара", en: "Pair" },
        designations: ["P1"],
        components: [
          { id: "a", name: "Куб A", ref: "cube", at: [0, 0, 0] },
          { id: "b", name: "Куб B", ref: "cube", at: [20, 0, 0] },
        ],
      },
    ],
    tables: [],
    materials: {
      steel: { name: "Сталь", color: "#888", metalness: 0.9, roughness: 0.3, density: 7850 },
    },
    lists: {},
    categories: [],
  });

  const res = buildEntry(cat.parts["pair"], cat, {}, {}, "draft");

  it("returns original result when nothing is hidden", () => {
    expect(filterBuildResult(res, new Set())).toBe(res);
  });

  it("filters out hidden groups and recalculates mass and volume", () => {
    const filtered = filterBuildResult(res, new Set(["b"]));
    expect(filtered.instances).toHaveLength(1);
    expect(filtered.instances[0].group).toBe("a");
    expect(filtered.mass).toBeCloseTo(res.mass / 2, 4);
    expect(filtered.volume).toBeCloseTo(res.volume / 2, 4);
  });
});
