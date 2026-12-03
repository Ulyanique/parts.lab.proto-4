import type { Quality } from "../engine/build";

export type Lang = "ru" | "en";

export interface UiPrefs {
  quality: Quality;
  showLeft: boolean;
  showRight: boolean;
  lang: Lang;
  favorites: string[];
}

const KEY = "partgen:prefs:v1";

const DEFAULTS: UiPrefs = {
  quality: "standard",
  showLeft: true,
  showRight: true,
  lang: "ru",
  favorites: [],
};

function isQuality(v: unknown): v is Quality {
  return v === "draft" || v === "standard" || v === "fine";
}

function isLang(v: unknown): v is Lang {
  return v === "ru" || v === "en";
}

export function loadPrefs(storage?: Pick<Storage, "getItem">): UiPrefs {
  try {
    const store = storage ?? (typeof localStorage !== "undefined" ? localStorage : undefined);
    const raw = store?.getItem(KEY);
    if (!raw) return { ...DEFAULTS, favorites: [] };
    const parsed = JSON.parse(raw) as Partial<UiPrefs>;
    return {
      quality: isQuality(parsed.quality) ? parsed.quality : DEFAULTS.quality,
      showLeft: typeof parsed.showLeft === "boolean" ? parsed.showLeft : DEFAULTS.showLeft,
      showRight: typeof parsed.showRight === "boolean" ? parsed.showRight : DEFAULTS.showRight,
      lang: isLang(parsed.lang) ? parsed.lang : DEFAULTS.lang,
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites.filter((x): x is string => typeof x === "string") : [],
    };
  } catch {
    return { ...DEFAULTS, favorites: [] };
  }
}

export function savePrefs(prefs: UiPrefs, storage?: Pick<Storage, "setItem">): void {
  try {
    const store = storage ?? (typeof localStorage !== "undefined" ? localStorage : undefined);
    store?.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // ignore quota / private mode errors
  }
}
