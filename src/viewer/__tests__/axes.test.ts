import { describe, expect, it } from "vitest";
import { Quaternion } from "three";
import { projectAxes } from "../axes";

describe("viewer/axes", () => {
  it("projects identity camera quaternion to standard screen axes", () => {
    const axes = projectAxes(new Quaternion());
    const byId = Object.fromEntries(axes.map((a) => [a.id, a]));
    expect(byId.X.x).toBeCloseTo(1, 5);
    expect(byId.X.y).toBeCloseTo(0, 5);
    expect(byId.Y.x).toBeCloseTo(0, 5);
    expect(byId.Y.y).toBeCloseTo(-1, 5); // SVG Y points down
    expect(byId.Z.z).toBeCloseTo(1, 5);
  });

  it("sorts axes back-to-front by depth", () => {
    const axes = projectAxes(new Quaternion());
    expect(axes[0].z).toBeLessThanOrEqual(axes[1].z);
    expect(axes[1].z).toBeLessThanOrEqual(axes[2].z);
  });
});
