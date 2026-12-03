import { describe, expect, it } from "vitest";
import { fmtDimensions, fmtMass, fmtVolume, sanitizeFilename } from "../format";

describe("utils/format", () => {
  it("formats mass across grams and kilograms", () => {
    expect(fmtMass(12.345)).toBe("12.35 г");
    expect(fmtMass(250.44)).toBe("250.4 г");
    expect(fmtMass(1520)).toBe("1.520 кг");
  });

  it("formats volume from mm3 to cm3", () => {
    expect(fmtVolume(2500)).toBe("2.50 см³");
    expect(fmtVolume(250000)).toBe("250.0 см³");
  });

  it("formats dimensions and sanitizes filenames", () => {
    expect(fmtDimensions([10, 20.5, 120.44])).toBe("10.00 × 20.50 × 120.4");
    expect(sanitizeFilename("Болт M10×40 / ISO 4017!")).toBe("Болт_M10×40_ISO_4017");
  });
});
