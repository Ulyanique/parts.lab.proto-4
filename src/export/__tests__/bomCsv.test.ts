import { describe, expect, it } from "vitest";
import { buildCatalog, buildEntry } from "../../engine/build";
import { buildBomCsv } from "../bomCsv";

describe("export/bomCsv", () => {
  const cat = buildCatalog({
    parts: [
      {
        id: "ball",
        kind: "part",
        category: "test",
        name: { ru: "Шарик", en: "Ball" },
        designations: ["B1"],
        bodies: [
          {
            name: "Тело",
            material: "steel",
            solid: { type: "extrude", z0: 0, z1: 4, shape: { type: "circle", d: 4 } },
          },
        ],
      },
      {
        id: "set",
        kind: "assembly",
        category: "test",
        name: { ru: "Набор", en: "Set" },
        designations: ["S1"],
        components: [
          { id: "balls", name: "Шарик", ref: "ball", at: [10, 0, 0], pattern: { polar: { count: 4 } } },
        ],
      },
    ],
    tables: [],
    materials: {
      steel: { name: "Сталь ШХ15", color: "#aaa", metalness: 0.9, roughness: 0.2, density: 7850 },
    },
    lists: {},
    categories: [],
  });

  it("exports grouped BOM as semicolon-delimited UTF-8 CSV", () => {
    const res = buildEntry(cat.parts["set"], cat, {}, {}, "draft");
    const csv = buildBomCsv(res, cat);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    const lines = csv.slice(1).trim().split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe("Позиция;Наименование;Кол-во;Материалы;Масса, г");
    expect(lines[1]).toContain("1;Шарик;4;Сталь ШХ15;");
  });
});
