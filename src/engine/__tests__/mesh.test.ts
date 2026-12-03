import { describe, expect, it } from "vitest";
import { Matrix4 } from "three";
import { bboxOf, emptyMesh, mergeMeshes, signedVolume, transformMesh, triCount } from "../mesh";
import { extrude } from "../solids";

describe("engine/mesh", () => {
  const unitCube = () =>
    extrude(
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

  it("computes volume, bounding box, and triangle count for a cube", () => {
    const cube = unitCube();
    expect(Math.abs(signedVolume(cube))).toBeCloseTo(1000, 3);
    expect(triCount(cube)).toBe(12);
    const bb = bboxOf(cube);
    expect(bb).not.toBeNull();
    expect(bb!.min).toEqual([0, 0, 0]);
    expect(bb!.max).toEqual([10, 10, 10]);
  });

  it("handles empty meshes safely", () => {
    const m = emptyMesh();
    expect(triCount(m)).toBe(0);
    expect(signedVolume(m)).toBe(0);
    expect(bboxOf(m)).toBeNull();
  });

  it("transforms and merges meshes accurately", () => {
    const a = unitCube();
    const b = transformMesh(unitCube(), new Matrix4().makeTranslation(20, 0, 0));
    const merged = mergeMeshes([a, b]);
    expect(triCount(merged)).toBe(24);
    expect(Math.abs(signedVolume(merged))).toBeCloseTo(2000, 3);
    const bb = bboxOf(merged)!;
    expect(bb.min).toEqual([0, 0, 0]);
    expect(bb.max).toEqual([30, 10, 10]);
  });
});
