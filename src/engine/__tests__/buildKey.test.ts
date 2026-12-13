import { describe, expect, it } from "vitest";
import { catalog } from "../../catalog";
import { buildKey, isBuildCurrent } from "../buildKey";

const def = catalog.parts.iso7089;
const initial = buildKey(def, {}, {}, "draft");

describe("export freshness", () => {
  it("requires a successfully completed matching configuration", () => {
    expect(isBuildCurrent(undefined, initial, null)).toBe(false);
    expect(isBuildCurrent(initial, initial, null)).toBe(true);
    expect(isBuildCurrent(initial, initial, "build failed")).toBe(false);
  });

  it("invalidates immediately for every export input, even the same part id", () => {
    const keys = [
      buildKey(catalog.parts.iso4017, {}, {}, "draft"),
      buildKey(def, { size: "M12" }, {}, "draft"),
      buildKey(def, {}, { main: "steel_plain" }, "draft"),
      buildKey(def, {}, {}, "fine"),
      buildKey({ ...def, designation: "Custom" }, {}, {}, "draft"),
    ];
    for (const key of keys) expect(isBuildCurrent(initial, key, null)).toBe(false);
  });
});
