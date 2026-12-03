export interface InitialUrlState {
  partId: string;
  values: Record<string, Record<string, any>>;
  slots: Record<string, Record<string, string>>;
}

function parseParamValue(raw: string): any {
  if (raw === "true") return true;
  if (raw === "false") return false;
  if (raw !== "" && Number.isFinite(Number(raw))) return Number(raw);
  return raw;
}

export function readUrlState(search: string, defaultPart = "iso4017"): InitialUrlState {
  const q = new URLSearchParams(search);
  const partId = q.get("part") || defaultPart;
  const partVals: Record<string, any> = {};
  const partSlots: Record<string, string> = {};

  q.forEach((val, key) => {
    if (key.startsWith("p.")) partVals[key.slice(2)] = parseParamValue(val);
    else if (key.startsWith("m.")) partSlots[key.slice(2)] = val;
  });

  return {
    partId,
    values: Object.keys(partVals).length ? { [partId]: partVals } : {},
    slots: Object.keys(partSlots).length ? { [partId]: partSlots } : {},
  };
}

export function buildShareUrl(
  baseUrl: string,
  partId: string,
  values: Record<string, any>,
  slots: Record<string, string>,
): string {
  const url = new URL(baseUrl);
  url.search = "";
  url.searchParams.set("part", partId);
  for (const [k, v] of Object.entries(values)) {
    if (v !== undefined && v !== null) url.searchParams.set(`p.${k}`, String(v));
  }
  for (const [k, v] of Object.entries(slots)) {
    if (v) url.searchParams.set(`m.${k}`, v);
  }
  return url.toString();
}
