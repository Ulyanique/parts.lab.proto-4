import { describe, expect, it } from "vitest";
import { bboxOf, signedVolume, triCount } from "../mesh";
import { buildThread } from "../thread";

describe("engine/thread", () => {
  it("builds an external ISO 68-1 M10x1.5 thread with valid bounds and volume", () => {
    const m = buildThread({ major: 10, pitch: 1.5, z0: 0, z1: 12, internal: false, hand: 1, steps: 24 });
    expect(triCount(m)).toBeGreaterThan(100);
    expect(Math.abs(signedVolume(m))).toBeGreaterThan(500);
    const bb = bboxOf(m)!;
    expect(bb.min[2]).toBeCloseTo(0, 2);
    expect(bb.max[2]).toBeCloseTo(12, 2);
    expect(bb.max[0] - bb.min[0]).toBeLessThanOrEqual(10.1);
  });

  it("builds an internal M10x1.5 thread sleeve", () => {
    const m = buildThread({ major: 10, pitch: 1.5, z0: 0, z1: 8, internal: true, outer: 7, hand: 1, steps: 24 });
    expect(triCount(m)).toBeGreaterThan(100);
    expect(Math.abs(signedVolume(m))).toBeGreaterThan(200);
    const bb = bboxOf(m)!;
    expect(bb.max[0] - bb.min[0]).toBeCloseTo(14, 1);
  });
});
