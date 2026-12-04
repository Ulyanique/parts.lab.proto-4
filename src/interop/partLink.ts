import { resolve, type Catalog } from "../engine/build";
import { parseParamValue, parsePartLink, safeLinkKey, type InitialUrlState, type UrlValue } from "../utils/urlState";

/** Bounded URL input → this catalog's form resolver. No guessed foreign ID or alloy conversions. */
export function readPartLink(location: { hash: string; search: string }, catalog: Catalog): InitialUrlState | null {
  const link = parsePartLink(location.hash, location.search);
  if (!link || !Object.prototype.hasOwnProperty.call(catalog.parts, link.partId)) return null;
  const def = catalog.parts[link.partId];
  const defaults = resolve(def, catalog, {}, {});
  if (defaults.error) return null;
  const input: Record<string, UrlValue> = {}, slots: Record<string, string> = {};
  for (const baseParam of defaults.params) {
    if (!safeLinkKey(baseParam.key)) continue;
    const raw = link.values.get(baseParam.key);
    if (raw === undefined || raw.trim() === "") continue;
    // Resolve in form order, not URL order: later options can depend on earlier inputs.
    const param = resolve(def, catalog, input, {}).params.find(p => p.key === baseParam.key);
    if (!param) continue;
    let value = parseParamValue(raw);
    if (param.options?.some(o => typeof o.v === "string" && o.v === raw)) value = raw;
    if (param.type === "number") {
      if (typeof value !== "number") continue;
    } else if (param.type === "select") {
      // Numeric choices retain nearest-choice form behavior; invalid strings never select an arbitrary first option.
      if (!param.options?.some(o => o.v === value)
        && !(typeof value === "number" && param.options?.every(o => typeof o.v === "number"))) continue;
    } else if (typeof value !== "boolean") continue;
    input[param.key] = value;
  }
  const singleSlot = defaults.slots.length === 1 ? defaults.slots[0].key : undefined;
  for (const slot of defaults.slots) {
    if (!safeLinkKey(slot.key)) continue;
    // Explicit named slot wins over a direct same-name field, then legacy single-material shorthand.
    const raw = link.slots.get(slot.key) ?? link.values.get(slot.key)
      ?? (singleSlot ? link.values.get("material") : undefined);
    if (raw && slot.options.includes(raw) && Object.prototype.hasOwnProperty.call(catalog.materials, raw)) slots[slot.key] = raw;
  }
  const normalized = resolve(def, catalog, input, slots);
  if (normalized.error) return null;
  const values = Object.fromEntries(Object.keys(input).map(k => [k, normalized.values[k]]));
  return { partId: link.partId,
    values: Object.keys(values).length ? { [link.partId]: values } : {},
    slots: Object.keys(slots).length ? { [link.partId]: slots } : {} };
}
