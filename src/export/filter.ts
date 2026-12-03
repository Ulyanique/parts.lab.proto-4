import type { BuildResult, BuiltPart } from "../engine/build";
import { BBox, transformBox, triCount, unionBox } from "../engine/mesh";

/**
 * Возвращает отфильтрованный `BuildResult`, содержащий только видимые группы (не входящие в `hidden`),
 * с пересчитанными массой, объёмом, габаритом и числом треугольников.
 */
export function filterBuildResult(res: BuildResult, hidden: ReadonlySet<string>): BuildResult {
  if (!hidden.size) return res;
  const instances = res.instances.filter((ins) => !hidden.has(ins.group));
  let bbox: BBox | null = null;
  let mass = 0;
  let volume = 0;
  let triangles = 0;
  const seen = new Set<BuiltPart>();

  for (const ins of instances) {
    mass += ins.part.mass;
    volume += ins.part.volume;
    if (ins.part.bbox) bbox = unionBox(bbox, transformBox(ins.part.bbox, ins.matrix));
    if (!seen.has(ins.part)) {
      seen.add(ins.part);
      for (const b of ins.part.bodies) triangles += triCount(b.mesh);
    }
  }

  return {
    ...res,
    instances,
    mass,
    volume,
    bbox,
    triangles,
  };
}
