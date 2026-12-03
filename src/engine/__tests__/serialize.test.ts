import { describe, expect, it } from "vitest";
import { buildCatalog, buildEntry } from "../build";
import { deserializeBuildResult, serializeBuildResult } from "../serialize";

describe("engine/serialize", () => {
  const cat = buildCatalog({
    parts: [
      {
        id: "cyl",
        kind: "part",
        category: "test",
        name: { ru: "Цилиндр", en: "Cylinder" },
        designations: ["C1"],
        bodies: [
          {
            name: "Тело",
            material: "steel",
            solid: { type: "extrude", z0: 0, z1: 10, shape: { type: "circle", d: 10 } },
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

  it("round-trips BuildResult and collects transferable buffers", () => {
    const built = buildEntry(cat.parts["cyl"], cat, {}, {}, "draft");
    const { payload, transferables } = serializeBuildResult(built);

    expect(transferables.length).toBeGreaterThanOrEqual(2);
    expect(payload.instances[0].matrix).toHaveLength(16);

    const restored = deserializeBuildResult(payload);
    expect(restored.id).toBe(built.id);
    expect(restored.mass).toBeCloseTo(built.mass, 6);
    expect(restored.triangles).toBe(built.triangles);
    expect(Array.from(restored.instances[0].matrix.elements)).toEqual(Array.from(built.instances[0].matrix.elements));
  });
});
