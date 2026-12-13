import { describe, expect, it } from "vitest";
import { fitHalfHeight, framingScale } from "../cameraFit";

describe("aspect-aware camera framing", () => {
  it("retains desktop framing and adds horizontal room in portrait", () => {
    expect(fitHalfHeight(10, 2)).toBeCloseTo(13.2);
    expect(fitHalfHeight(10, 1)).toBeCloseTo(13.2);
    expect(fitHalfHeight(10, 0.5)).toBeCloseTo(26.4);
  });
  it("fits the sphere along both viewport axes", () => {
    for (const aspect of [0.25, 0.5, 1, 2, 4]) {
      const halfHeight = fitHalfHeight(20, aspect);
      expect(halfHeight).toBeGreaterThan(20);
      expect(halfHeight * aspect).toBeGreaterThan(20);
    }
  });
  it("has reversible resize scaling, preserving relative manual zoom", () => {
    const before = 37;
    const portrait = before * framingScale(0.5) / framingScale(2);
    expect(portrait).toBe(74);
    expect(portrait * framingScale(2) / framingScale(0.5)).toBe(before);
  });
});
