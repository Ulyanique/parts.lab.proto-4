import { BuildResult, BuiltPart, Catalog, Instance, PartDef, resolve } from "./build";

/**
 * Проверяет, зависит ли геометрия детали/сборки от выбранных материалов (`mat_<slot>`).
 * Если зависит, безопаснее выполнить полную перестройку геометрии.
 */
export function geometryDependsOnMaterials(def: PartDef): boolean {
  const payload = JSON.stringify({
    derive: def.derive,
    bodies: def.bodies,
    components: def.components,
  });
  return /\bmat_[a-zA-Z0-9_]+\b/.test(payload);
}

/**
 * Быстро обновляет материалы и пересчитывает массу на основе уже построенного `BuildResult`,
 * не перестраивая геометрию (CSG / резьбу / меши).
 */
export function reapplyMaterials(
  prev: BuildResult,
  def: PartDef,
  cat: Catalog,
  values: Record<string, any>,
  slots: Record<string, string>,
): BuildResult | null {
  if (prev.id !== def.id || geometryDependsOnMaterials(def)) return null;
  const t0 = performance.now();
  const resolved = resolve(def, cat, values, slots);
  if (resolved.error) return null;

  const partCache = new Map<string, BuiltPart>();
  const instances: Instance[] = prev.instances.map((ins) => {
    const matOverride = ins.slot ? resolved.slotVals[ins.slot] : undefined;
    const cacheKey = `${ins.part.id}|${matOverride ?? ""}|${ins.slot ?? ""}`;
    let nextPart = partCache.get(cacheKey);
    if (!nextPart) {
      const bodies = ins.part.bodies.map((b) => {
        const slot = b.slot ?? b.material;
        const matId = matOverride ?? resolved.slotVals[slot] ?? (cat.materials[slot] ? slot : b.material);
        const dens = cat.materials[matId]?.density ?? 7850;
        return { ...b, material: matId, mass: (b.volume * dens) / 1e6 };
      });
      const mass = bodies.reduce((s, b) => s + b.mass, 0);
      nextPart = { ...ins.part, bodies, mass };
      partCache.set(cacheKey, nextPart);
    }
    return { ...ins, part: nextPart };
  });

  const mass = instances.reduce((s, ins) => s + ins.part.mass, 0);
  return {
    ...prev,
    resolved,
    instances,
    mass,
    ms: performance.now() - t0,
  };
}
