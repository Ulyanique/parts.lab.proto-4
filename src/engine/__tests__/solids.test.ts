import { describe, expect, it } from "vitest";
import { bboxOf, signedVolume, triCount } from "../mesh";
import { csg, extrude, loft, revolve } from "../solids";

describe("engine/solids", () => {
  it("revolve builds a closed cylinder with accurate volume", () => {
    const cyl = revolve(
      [
        [0, 0],
        [5, 0],
        [5, 10],
        [0, 10],
      ],
      48,
    );
    const expected = Math.PI * 25 * 10;
    expect(Math.abs(signedVolume(cyl))).toBeGreaterThan(expected * 0.98);
    expect(Math.abs(signedVolume(cyl))).toBeLessThan(expected * 1.02);
  });

  it("loft builds a frustum (truncated cone) with accurate volume", () => {
    const seg = 32;
    const ring = (r: number): [number, number][] =>
      Array.from({ length: seg }, (_, i) => {
        const a = (2 * Math.PI * i) / seg;
        return [r * Math.cos(a), r * Math.sin(a)];
      });
    const frustum = loft([
      { z: 0, loops: [ring(10)] },
      { z: 12, loops: [ring(5)] },
    ]);
    // V = (1/3) * pi * h * (R^2 + R*r + r^2)
    const expected = (Math.PI * 12 * (100 + 50 + 25)) / 3;
    expect(Math.abs(signedVolume(frustum))).toBeGreaterThan(expected * 0.95);
    expect(Math.abs(signedVolume(frustum))).toBeLessThan(expected * 1.05);
  });

  it("csg subtract cuts a hole cleanly", async () => {
    const { createManifoldKernel } = await import("../boolean/manifold");
    const kernel = await createManifoldKernel();
    const outer = extrude(
      [
        [
          [-10, -10],
          [10, -10],
          [10, 10],
          [-10, 10],
        ],
      ],
      0,
      10,
    );
    const inner = extrude(
      [
        [
          [-5, -5],
          [5, -5],
          [5, 5],
          [-5, 5],
        ],
      ],
      -1,
      11,
    );
    const cut = csg("subtract", outer, inner, kernel);
    expect(triCount(cut)).toBeGreaterThan(0);
    // 20*20*10 - 10*10*10 = 4000 - 1000 = 3000
    expect(Math.abs(signedVolume(cut))).toBeCloseTo(3000, 0);
    const bb = bboxOf(cut)!;
    expect(bb.max[2] - bb.min[2]).toBeCloseTo(10, 2);
  });
});
