import { describe, expect, it } from "vitest";
import { buildCatalog, buildEntry } from "../../engine/build";
import { toProjectionSVG } from "../svg";

describe("export/svg", () => {
  const cat = buildCatalog({
    parts: [
      {
        id: "block",
        kind: "part",
        category: "test",
        name: { ru: "Блок", en: "Block" },
        designations: ["B1"],
        designation: "Блок 20×10×5",
        bodies: [
          {
            name: "Тело",
            material: "steel",
            solid: { type: "extrude", z0: 0, z1: 5, shape: { type: "rect", w: 20, h: 10 } },
          },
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

  it("exports valid SVG projection with viewBox and title", async () => {
    const built = buildEntry(cat.parts["block"], cat, {}, {}, "draft");
    const blob = toProjectionSVG(built, "front");
    const text = await blob.text();
    expect(text).toContain("<svg ");
    expect(text).toContain("viewBox=");
    expect(text).toContain("Блок 20×10×5 (front)");
    expect(text).toContain("<path ");
  });
});
