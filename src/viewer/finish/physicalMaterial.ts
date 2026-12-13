import { Color, MeshPhysicalMaterial } from "three";
import type { MaterialDef } from "../../engine/build";

/** Shared portable PBR values for viewport and GLB; no custom shader or texture ownership. */
export function physicalMaterial(def: MaterialDef): MeshPhysicalMaterial {
  return new MeshPhysicalMaterial({
    name: def.name,
    color: new Color(def.color),
    metalness: def.metalness,
    roughness: def.roughness,
    clearcoat: def.clearcoat ?? 0,
    clearcoatRoughness: def.clearcoatRoughness ?? 0.1,
    iridescence: def.iridescence ?? 0,
    iridescenceIOR: def.iridescenceIOR ?? 1.3,
    iridescenceThicknessMinimum: def.iridescenceThickness?.[0] ?? 100,
    iridescenceThicknessMaximum: def.iridescenceThickness?.[1] ?? 400,
    sheen: def.sheen ?? 0,
    sheenRoughness: 0.55,
    sheenColor: new Color(def.color).lerp(new Color("#ffffff"), 0.4),
    envMapIntensity: 1,
  });
}
