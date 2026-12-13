import { describe, expect, it } from "vitest";
import fixtures from "../topology/fixtures.json";
import { auditMesh } from "../topology/audit";
import { compactMesh } from "../topology/compact";

describe("parts.lab topology-fixtures/v1", () => {
  for (const fixture of fixtures.cases) {
    it(fixture.id, () => {
      expect(auditMesh(fixture.positions, fixture.indices)).toMatchObject(fixture.expected);
      if (fixture.weldedExpected) {
        expect(auditMesh(fixture.positions, fixture.indices, 1e-4)).toMatchObject(fixture.weldedExpected);
      }
    });
  }

  it("does not accept NaN or invalid buffer dimensions", () => {
    expect(auditMesh([NaN, 0, 0], [0, 0, 0]).invalid).toBe(1);
    expect(auditMesh([0, 0], [0, 0]).invalid).toBeGreaterThan(0);
    expect(() => auditMesh([], [], -1)).toThrow("tolerance");
  });

  it("compacts a duplicated seam without moving retained coordinates or mutating input", () => {
    const mesh = { pos: Float64Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0, 1e-8, 0, 0]), idx: Uint32Array.from([0, 1, 2, 3, 0, 1]) };
    const before = structuredClone(mesh);
    const clean = compactMesh(mesh, 1e-7);
    expect([...clean.pos]).toEqual([...mesh.pos.slice(0, 9)]);
    expect([...clean.idx]).toEqual([0, 1, 2]);
    expect(mesh).toEqual(before);
    // Cleaning a seam must not silently cap a real hole.
    expect(auditMesh(clean.pos, clean.idx).openEdges).toBe(3);
  });
});
