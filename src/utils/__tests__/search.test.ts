import { describe, expect, it } from "vitest";
import { matchesPart } from "../search";

describe("utils/search", () => {
  const bolt = {
    id: "iso4017",
    name: { ru: "Болт с шестигранной головкой", en: "Hexagon head screw" },
    designations: ["ISO 4017", "DIN 933", "ГОСТ 7805-70"],
    tags: ["крепёж", "резьба"],
  };

  it("matches empty or whitespace query", () => {
    expect(matchesPart(bolt, "")).toBe(true);
    expect(matchesPart(bolt, "   ")).toBe(true);
  });

  it("matches multi-token case-insensitive queries across fields", () => {
    expect(matchesPart(bolt, "iso 4017")).toBe(true);
    expect(matchesPart(bolt, "din 933 болт")).toBe(true);
    expect(matchesPart(bolt, "hexagon резьба")).toBe(true);
    expect(matchesPart(bolt, "гост 7805")).toBe(true);
  });

  it("rejects queries where any token is missing", () => {
    expect(matchesPart(bolt, "iso 4032")).toBe(false);
    expect(matchesPart(bolt, "болт гайка")).toBe(false);
  });
});
