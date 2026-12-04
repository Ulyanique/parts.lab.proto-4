import { beforeAll, describe, expect, it } from "vitest";
import regressions from "../topology/regressions.json";
import { catalog } from "../../catalog";
import { buildEntry, type Quality } from "../build";
import { createManifoldKernel } from "../boolean/manifold";
import type { BooleanKernel } from "../boolean/types";
import { validateBuild } from "../validateBuild";
import { auditMesh } from "../topology/audit";
import { buildThread } from "../thread";
import { bboxOf, signedVolume } from "../mesh";

let kernel: BooleanKernel;
beforeAll(async () => { kernel = await createManifoldKernel(); });


for (const quality of ["draft", "standard", "fine"] as Quality[]) {
  describe(`confirmed geometry regressions (${quality})`, () => {
    it.each(regressions)("$id $tag is closed, consistently oriented, without degenerate or duplicate triangles", ({ id, values }) => {
      const result = buildEntry(catalog.parts[id], catalog, values, {}, quality, kernel);
      expect(validateBuild(result)).toEqual([]);
    }, 20000);
  });
}

describe("thread seam and collapsed internal caps", () => {
  it.each([1, -1])("shares the seam and cap boundaries for hand=%i", (hand) => {
    const mesh = buildThread({ major: 10, pitch: 1.5, z0: 0, z1: 8.4, internal: true, outer: 5, hand, steps: 36, clip: [[0, 5.4], [0.6, 2], [7.8, 2], [8.4, 5.4]] });
    expect(auditMesh(mesh.pos, mesh.idx)).toMatchObject({ openEdges: 0, nonManifoldEdges: 0, inconsistentWindingEdges: 0, degenerate: 0 });
    expect(signedVolume(mesh)).toBeGreaterThan(0);
    expect(bboxOf(mesh)!.max[2]).toBe(8.4);
  });

  it.each([0, -1, Infinity, NaN])("rejects unsafe direct API pitch %s", (pitch) => {
    expect(() => buildThread({ major: 10, pitch, z0: 0, z1: 8, internal: false, hand: 1, steps: 36 })).toThrow("thread");
  });
});
