import { beforeAll, describe, expect, it } from "vitest";
import { createManifoldKernel } from "../boolean/manifold";
import type { BooleanKernel } from "../boolean/types";
import { csg, extrude } from "../solids";
import { emptyMesh, signedVolume } from "../mesh";
import { auditMesh } from "../topology/audit";

let kernel: BooleanKernel;
beforeAll(async () => { kernel = await createManifoldKernel(); });
const box = (x: number) => extrude([[[x, 0], [x + 10, 0], [x + 10, 10], [x, 10]]], 0, 10);

describe("parts.lab BooleanKernel port (manifold-3d)", () => {
  it.each(["subtract", "intersect", "union"] as const)("%s preserves set volume and clean indexed topology", (op) => {
    const a = box(0), b = box(5);
    const before = structuredClone(a);
    const result = kernel[op](a, [b]);
    expect(signedVolume(result)).toBeCloseTo(op === "union" ? 1500 : 500, 3);
    expect(auditMesh(result.pos, result.idx)).toMatchObject({ openEdges: 0, nonManifoldEdges: 0, inconsistentWindingEdges: 0, degenerate: 0, duplicateTriangles: 0, invalid: 0 });
    expect(a).toEqual(before);
  });

  it("rejects missing kernel and open inputs rather than returning an uncut solid", () => {
    expect(() => csg("subtract", box(0), box(5))).toThrow("BooleanKernel");
    const broken = box(0);
    broken.idx = broken.idx.slice(3);
    expect(() => kernel.subtract(box(0), [broken])).toThrow("operand 2");
    // A failure must not poison the kernel or leave the next operation unusable.
    expect(signedVolume(kernel.subtract(box(0), [box(5)]))).toBeCloseTo(500);
  });

  it("refuses coordinates beyond the documented Float32 precision budget", () => {
    expect(() => kernel.union(box(2000), [box(2005)])).toThrow("precision budget");
  });

  it("implements empty-set algebra correctly", () => {
    expect(kernel.intersect(box(0), [emptyMesh()]).idx.length).toBe(0);
    expect(kernel.subtract(emptyMesh(), [box(0)]).idx.length).toBe(0);
    expect(signedVolume(kernel.union(emptyMesh(), [box(0)]))).toBeCloseTo(1000);
  });
});
