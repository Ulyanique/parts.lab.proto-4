import { describe, expect, it } from "vitest";
import { buildCatalog, buildEntry } from "../../engine/build";
import { fileBase, toJSON, toOBJZip, toSTL } from "../exporters";

describe("export/exporters", () => {
  const cat = buildCatalog({
    parts: [
      {
        id: "box",
        kind: "part",
        category: "test",
        name: { ru: "Брусок", en: "Box" },
        designations: ["BOX-1"],
        designation: "Брусок 10×10×10",
        slots: { main: { label: "Материал", options: ["steel"], default: "steel" } },
        bodies: [
          {
            name: "Тело",
            material: "main",
            solid: { type: "extrude", z0: 0, z1: 10, shape: { type: "rect", w: 10, h: 10 } },
          },
        ],
      },
    ],
    tables: [],
    materials: {
      steel: { name: "Сталь", color: "#888888", metalness: 0.9, roughness: 0.3, density: 7850 },
    },
    lists: {},
    categories: [],
  });

  const def = cat.parts["box"];
  const res = buildEntry(def, cat, {}, {}, "draft");

  it("sanitizes fileBase from designation", () => {
    expect(fileBase(res)).toBe("Брусок_10×10×10");
  });

  it("exports valid binary STL with exact triangle count", async () => {
    const blob = toSTL(res);
    const buf = await blob.arrayBuffer();
    const dv = new DataView(buf);
    const triCount = dv.getUint32(80, true);
    expect(triCount).toBe(res.triangles);
    expect(buf.byteLength).toBe(84 + triCount * 50);
  });

  it("exports valid ZIP archive for OBJ+MTL", async () => {
    const blob = toOBJZip(res, cat);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    // ZIP local file header magic: PK\x03\x04
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);
  });

  it("exports structured JSON metadata", async () => {
    const blob = toJSON(res, def, cat);
    const parsed = JSON.parse(await blob.text());
    expect(parsed.id).toBe("box");
    expect(parsed.designation).toBe("Брусок 10×10×10");
    expect(parsed.volume_mm3).toBeGreaterThan(990);
  });
});
