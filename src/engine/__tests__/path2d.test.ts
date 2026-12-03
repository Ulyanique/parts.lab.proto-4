import { describe, expect, it } from "vitest";
import { buildLoops, buildPath } from "../path2d";

describe("engine/path2d", () => {
  it("builds a closed rectangular path with fillets and chamfers", () => {
    const pts = buildPath(
      [
        [0, 0, 1],
        [10, 0, 0, 1],
        [10, 10],
        [0, 10],
      ],
      {},
      32,
      true,
    );
    expect(pts.length).toBeGreaterThan(4);
  });

  it("builds standard 2D shapes: circle, polygon, rect, slot, keyed_bore, gear", () => {
    const circle = buildLoops({ type: "circle", d: 20 }, {}, 32);
    expect(circle).toHaveLength(1);
    expect(circle[0]).toHaveLength(32);

    const hex = buildLoops({ type: "polygon", n: 6, af: 17 }, {}, 32);
    expect(hex).toHaveLength(1);
    expect(hex[0]).toHaveLength(6);

    const rectWithHole = buildLoops(
      { type: "rect", w: 20, h: 10, holes: [{ type: "circle", d: 4 }] },
      {},
      24,
    );
    expect(rectWithHole).toHaveLength(2);

    const slot = buildLoops({ type: "slot", l: 16, w: 6 }, {}, 24);
    expect(slot[0].length).toBeGreaterThan(8);

    const bore = buildLoops({ type: "keyed_bore", d: 20, b: 6, t2: 22.8 }, {}, 32);
    expect(bore[0].length).toBeGreaterThan(10);

    const gear = buildLoops({ type: "gear", m: 2, z: 16 }, {}, 32);
    expect(gear[0].length).toBeGreaterThan(64);
  });
});
