import { describe, expect, it } from "vitest";
import { extrude } from "../../engine/solids";
import { geometryOf, renderDataOf } from "../render";

describe("viewer/render", () => {
  const box = extrude(
    [
      [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
      ],
    ],
    0,
    10,
  );

  it("builds position and unit normal arrays for rendering", () => {
    const rd = renderDataOf(box);
    expect(rd.position.length).toBeGreaterThan(0);
    expect(rd.normal.length).toBe(rd.position.length);
    // Check first normal is unit length
    const len = Math.hypot(rd.normal[0], rd.normal[1], rd.normal[2]);
    expect(len).toBeCloseTo(1, 5);
  });

  it("creates a Three.js BufferGeometry with position and normal attributes", () => {
    const geom = geometryOf(box);
    expect(geom.getAttribute("position")).toBeDefined();
    expect(geom.getAttribute("normal")).toBeDefined();
    expect(geom.getAttribute("position").count).toBe(box.idx.length);
    geom.dispose();
  });
});
