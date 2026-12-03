import { describe, expect, it } from "vitest";
import { loadPrefs, savePrefs } from "../storage";

describe("utils/storage", () => {
  it("returns defaults when storage is empty or malformed", () => {
    const empty = { getItem: () => null };
    expect(loadPrefs(empty)).toEqual({
      quality: "standard",
      showLeft: true,
      showRight: true,
      lang: "ru",
      favorites: [],
    });

    const broken = { getItem: () => "{not-json" };
    expect(loadPrefs(broken)).toEqual({
      quality: "standard",
      showLeft: true,
      showRight: true,
      lang: "ru",
      favorites: [],
    });
  });

  it("saves and restores valid UI preferences including lang and favorites", () => {
    const map = new Map<string, string>();
    const store = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
    };
    savePrefs({ quality: "fine", showLeft: false, showRight: true, lang: "en", favorites: ["iso4017", "din127"] }, store);
    expect(loadPrefs(store)).toEqual({
      quality: "fine",
      showLeft: false,
      showRight: true,
      lang: "en",
      favorites: ["iso4017", "din127"],
    });
  });
});
