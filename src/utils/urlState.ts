export type UrlValue = string | number | boolean;
export interface InitialUrlState {
  partId: string;
  values: Record<string, Record<string, UrlValue>>;
  slots: Record<string, Record<string, string>>;
}
export interface RawPartLink {
  partId: string;
  values: Map<string, string>;
  slots: Map<string, string>;
}

// Bounded untrusted text; these limits are local reader policy, not universal LABS budgets.
export const LINK_LIMITS = { characters: 16384, pairs: 128, key: 128, value: 1024 } as const;
export const safeLinkKey = (key: string) => Boolean(key) && key.length <= LINK_LIMITS.key
  && !["__proto__", "prototype", "constructor"].includes(key);

export function parseParamValue(raw: string): UrlValue {
  if (raw === "true") return true;
  if (raw === "false") return false;
  if (raw.trim() !== "" && Number.isFinite(Number(raw))) return Number(raw);
  return raw;
}

/** Hash is authoritative when nonempty, even if invalid. Never merge two links. */
export function parsePartLink(hash: string, search: string): RawPartLink | null {
  if (hash.length + search.length > LINK_LIMITS.characters) return null;
  const raw = hash.replace(/^#/, "");
  const split = raw.indexOf("?");
  const query = new URLSearchParams(raw ? (split < 0 ? "" : raw.slice(split + 1)) : search);
  let partId: string;
  try { partId = raw ? decodeURIComponent(split < 0 ? raw : raw.slice(0, split)) : query.get("part") ?? ""; }
  catch { return null; }
  if (!safeLinkKey(partId)) return null;
  const values = new Map<string, string>(), slots = new Map<string, string>();
  let count = 0;
  for (const [key, value] of query) {
    if (++count > LINK_LIMITS.pairs || key.length > LINK_LIMITS.key || value.length > LINK_LIMITS.value) return null;
    let target: Map<string, string> | undefined, name = "";
    if (raw) {
      if (key.startsWith("m_")) { target = slots; name = key.slice(2); }
      else if (key.startsWith("m.")) { target = slots; name = key.slice(2); }
      else { target = values; name = key; }
    } else if (key.startsWith("p.")) { target = values; name = key.slice(2); }
    else if (key.startsWith("m.")) { target = slots; name = key.slice(2); }
    if (target && safeLinkKey(name)) target.set(name, value); // Last duplicate value wins, as in existing proto-4.
  }
  return { partId, values, slots };
}

/** Legacy query-only API. Catalog-aware application entry point is readPartLink. */
export function readUrlState(search: string, defaultPart = "iso4017"): InitialUrlState {
  const link = parsePartLink("", search);
  if (!link) return { partId: defaultPart, values: {}, slots: {} };
  const values = Object.fromEntries([...link.values].map(([k, v]) => [k, parseParamValue(v)]));
  const slots = Object.fromEntries(link.slots);
  return { partId: link.partId,
    values: Object.keys(values).length ? { [link.partId]: values } : {},
    slots: Object.keys(slots).length ? { [link.partId]: slots } : {} };
}

/** Keep the established proto-4 writer until cross-project parameter/material IDs are reconciled. */
export function buildShareUrl(
  baseUrl: string,
  partId: string,
  values: Record<string, unknown>,
  slots: Record<string, string>,
): string {
  const url = new URL(baseUrl);
  url.search = "";
  url.hash = ""; // A stale authoritative hash must never override the newly copied query link.
  url.searchParams.set("part", partId);
  for (const [k, v] of Object.entries(values)) {
    if (safeLinkKey(k) && (typeof v === "string" || typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v))))
      url.searchParams.set(`p.${k}`, String(v));
  }
  for (const [k, v] of Object.entries(slots)) {
    if (safeLinkKey(k) && v) url.searchParams.set(`m.${k}`, v);
  }
  return url.toString();
}
