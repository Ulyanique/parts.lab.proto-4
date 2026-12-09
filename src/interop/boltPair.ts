import type { Catalog, PartDef, Resolved } from "../engine/build";
import { LINK_LIMITS, parsePartLink } from "../utils/urlState";
import profile from "../../standards/conformance/bolt-pair-v1/profile.json";

export const boltPair = profile;
function hash(params: Record<string, string | number>) {
  return `#${profile.partId}?${new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]))}`;
}
/** Two explicit native projections; no global alias registration or generic URL rewrite. */
export const boltPairLinks = {
  local: hash({ ...profile.local.values, m_main: profile.local.slots.main }),
  peer: hash(profile.peer.params),
};

/** Fail closed if the current form, appearance, or any checked catalog field has drifted. */
export function boltPairIssues(def: PartDef, resolved: Resolved, catalog: Catalog, custom: boolean, appearance: boolean): string[] {
  const issues: string[] = [];
  if (custom) issues.push("Есть локальная JSON-правка детали — она не переносится.");
  if (appearance) issues.push("Есть внешний appearance — он не переносится.");
  if (def.id !== profile.partId || resolved.error) issues.push("Нужна штатная деталь ISO 4017 без ошибки формы.");
  for (const [k, v] of Object.entries(profile.local.values)) {
    if (resolved.values[k] !== v) issues.push(`Для этого примера требуется ${k}=${v}.`);
  }
  if (resolved.slotVals.main !== profile.local.slots.main) issues.push("Нужен материал zinc_clear, без автоматической замены.");
  for (const [k, v] of Object.entries(profile.dimensionsMm)) {
    if (resolved.scope[k] !== v) issues.push(`Проверяемый размер ${k} отличается от закреплённого примера.`);
  }
  const mat = catalog.materials[profile.local.slots.main];
  if (mat?.density !== profile.densityKgM3) issues.push("Плотность материала изменилась: требуется новая сверка.");
  for (const [k, v] of Object.entries(profile.appearance)) {
    if (JSON.stringify(mat?.[k as keyof typeof mat]) !== JSON.stringify(v)) issues.push(`Поле материала ${k} изменилось: требуется новая сверка.`);
  }
  return issues;
}

/** Dedicated explicit proto-3 import, never used by the permissive generic URL reader. */
export function inspectPeerBoltLink(text: string) {
  if (text.length > LINK_LIMITS.characters) throw new Error("Ссылка слишком длинная.");
  let fragment = text.trim();
  if (!fragment.startsWith("#")) {
    let url: URL;
    try { url = new URL(fragment); } catch { throw new Error("Вставьте hash или полный HTTP(S) URL proto-3."); }
    if (!["http:", "https:"].includes(url.protocol) || url.search || url.username || url.password)
      throw new Error("Нужен HTTP(S) URL без query и учётных данных; адрес не загружается.");
    fragment = url.hash;
  }
  const raw = parsePartLink(fragment, "");
  if (!raw || raw.partId !== profile.partId || raw.slots.size) throw new Error("Нужна явная ссылка ISO 4017 proto-3, без material slots других форматов.");
  const params = new URLSearchParams(fragment.slice(fragment.indexOf("?") + 1));
  const expected = profile.peer.params as Record<string, string | number>;
  const keys = [...params.keys()];
  if (keys.length === 2 && new Set(keys).size === 2 && params.get("size") === "M10" && params.get("l") === "40")
    throw new Error("Proto-3 сократил ссылку: grade и finish не указаны. Их defaults зависят от версии и рабочего места. Для проверенного примера укажите явно grade=8.8 и finish=zinc; затем проверьте ссылку заново.");
  if (keys.length !== Object.keys(expected).length || new Set(keys).size !== keys.length
    || keys.some(k => !Object.prototype.hasOwnProperty.call(expected, k)))
    throw new Error("Нужны ровно size, l, grade, finish — без пропусков, дублей и дополнительных полей.");
  for (const [k, v] of Object.entries(expected)) {
    if (params.get(k) !== String(v)) throw new Error(`В этом проверенном примере требуется ${k}=${v}.`);
  }
  return { profile: profile.id, localHash: boltPairLinks.local,
    values: { ...profile.local.values }, slots: { ...profile.local.slots }, densityKgM3: profile.densityKgM3 };
}
