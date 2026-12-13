import Ajv from "ajv";
import schema from "../../standards/schemas/material.schema.json";
import type { MaterialDef } from "../engine/build";

export interface MaterialPackage {
  schema: "lab.material/1";
  id: string;
  name: string;
  source: { project: string; revision?: string };
  appearance?: {
    baseColor: string; metalness: number; roughness: number;
    clearcoat?: number; clearcoatRoughness?: number; sheen?: number;
    iridescence?: number; iridescenceIOR?: number; iridescenceThicknessNm?: number[];
  };
  engineering?: { densityKgM3: number };
  native?: {
    dialect: "parts-lab.proto-4/material" | "parts-lab.proto-3/material" | "matgen/graph" | "procmat/graph";
    version: 1;
    document: Record<string, unknown>;
  };
}

const validate = new Ajv({ strict: false, allErrors: false }).compile<MaterialPackage>(schema);
const MAX_BYTES = 500_000, MAX_DEPTH = 48, MAX_ITEMS = 50_000;

/** No network, evaluation, renderer or implicit graph conversion at the exchange boundary. */
export function parseBoundedJson(text: string): unknown {
  if (new TextEncoder().encode(text).length > MAX_BYTES) throw new Error("material exchange: exceeds 500 KB");
  const input: unknown = JSON.parse(text);
  let items = 0;
  const visit = (value: unknown, depth: number) => {
    if (++items > MAX_ITEMS || depth > MAX_DEPTH) throw new Error("material exchange: structure limit");
    if (typeof value === "number" && !Number.isFinite(value)) throw new Error("material exchange: non-finite number");
    if (!value || typeof value !== "object") return;
    for (const [key, child] of Object.entries(value)) {
      if (["__proto__", "prototype", "constructor"].includes(key)) throw new Error("material exchange: unsafe key");
      visit(child, depth + 1);
    }
  };
  visit(input, 0);
  return input;
}

export function parseMaterialPackage(text: string): MaterialPackage {
  const input = parseBoundedJson(text);
  if (!validate(input)) throw new Error(`material exchange: ${validate.errors?.[0]?.instancePath} ${validate.errors?.[0]?.message}`);
  const pkg = input;
  const film = pkg.appearance?.iridescenceThicknessNm;
  if (film && film[0] > film[1]) throw new Error("material exchange: reversed film range");
  return pkg;
}

function appearanceOf(def: MaterialDef): NonNullable<MaterialPackage["appearance"]> {
  return {
    baseColor: def.color, metalness: def.metalness, roughness: def.roughness,
    ...(def.clearcoat !== undefined ? { clearcoat: def.clearcoat } : {}),
    ...(def.clearcoatRoughness !== undefined ? { clearcoatRoughness: def.clearcoatRoughness } : {}),
    ...(def.sheen !== undefined ? { sheen: def.sheen } : {}),
    ...(def.iridescence !== undefined ? { iridescence: def.iridescence } : {}),
    ...(def.iridescenceIOR !== undefined ? { iridescenceIOR: def.iridescenceIOR } : {}),
    ...(def.iridescenceThickness !== undefined ? { iridescenceThicknessNm: [...def.iridescenceThickness] } : {}),
  };
}

/** Lossless native round-trip, plus explicit portable PBR/engineering subsets. */
export function packPartsMaterial(id: string, def: MaterialDef, source: MaterialPackage["source"] = { project: "parts-4" }): MaterialPackage {
  return parseMaterialPackage(JSON.stringify({
    schema: "lab.material/1", id, name: def.name, source,
    appearance: appearanceOf(def), engineering: { densityKgM3: def.density },
    native: { dialect: "parts-lab.proto-4/material", version: 1, document: def },
  }));
}

/** Only this dialect has a native adapter. A valid envelope does not validate/compile a graph. */
export function unpackPartsMaterial(text: string): { id: string; definition: MaterialDef } {
  const pkg = parseMaterialPackage(text);
  if (pkg.native?.dialect !== "parts-lab.proto-4/material") throw new Error("material exchange: native adapter required; graph was not converted");
  // The parts-native document has been checked by the conditional JSON schema above.
  const def = pkg.native.document as unknown as MaterialDef;
  const expected = appearanceOf(def), actual = pkg.appearance!;
  const keys = Object.keys(expected) as (keyof typeof expected)[];
  if (pkg.name !== def.name || pkg.engineering!.densityKgM3 !== def.density ||
      Object.keys(actual).length !== keys.length || keys.some((key) => JSON.stringify(expected[key]) !== JSON.stringify(actual[key]))) {
    throw new Error("material exchange: native/portable metadata mismatch");
  }
  return { id: pkg.id, definition: def };
}
