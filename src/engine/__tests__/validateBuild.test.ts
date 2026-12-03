import { describe, expect, it } from "vitest";
import { catalog } from "../../catalog";
import { buildEntry } from "../build";
import { catalogExitCode, validateBuild } from "../validateBuild";
import { boundedInteger } from "../limits";

const build = () => buildEntry(catalog.parts.iso7089, catalog, {}, {}, "draft");

describe("catalog quality gate", () => {
  it("accepts a closed catalog washer", () => expect(validateBuild(build())).toEqual([]));

  it("rejects open meshes instead of allowing up to 60 open edges", () => {
    const result = build();
    result.instances[0].part.bodies[0].mesh.idx = result.instances[0].part.bodies[0].mesh.idx.slice(3);
    expect(validateBuild(result).some((issue) => issue.includes("open="))).toBe(true);
  });

  it("reports invalid buffers, transforms, volume and bounding boxes", () => {
    const result = build();
    result.mass = Infinity;
    result.volume = NaN;
    result.bbox = null;
    result.instances[0].matrix.elements[0] = NaN;
    result.instances[0].part.bodies[0].mesh.pos[0] = NaN;
    const issues = validateBuild(result).join(" | ");
    for (const term of ["mass", "volume", "bounding box", "transform", "buffers"]) expect(issues).toContain(term);
  });

  it("fails on exceptions in all modes and on geometry in strict mode", () => {
    expect(catalogExitCode(0, 0, false)).toBe(0);
    expect(catalogExitCode(1, 0, false)).toBe(1);
    expect(catalogExitCode(0, 1, false)).toBe(1);
    expect(catalogExitCode(0, 1, true)).toBe(0);
    expect(catalogExitCode(1, 1, true)).toBe(1);
  });

  it.each([0, -1, 1.5, Infinity, NaN, 513])("rejects unsafe repetition count %s", (count) => {
    expect(() => boundedInteger(count, "count", 512)).toThrow("count");
  });
});
