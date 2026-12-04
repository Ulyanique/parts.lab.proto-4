import { BufferGeometry, Float32BufferAttribute } from "three";
import { MeshData, RenderData, toRenderData } from "../engine/mesh";

const rdCache = new WeakMap<MeshData, RenderData>();

/** Нормали с изломами + UV (кэшируется на объект сетки) */
export function renderDataOf(m: MeshData): RenderData {
  let r = rdCache.get(m);
  if (!r) {
    r = toRenderData(m);
    rdCache.set(m, r);
  }
  return r;
}

/** Creates a caller-owned GPU geometry. Only CPU arrays above are weakly cached. */
export function geometryOf(m: MeshData): BufferGeometry {
  const r = renderDataOf(m);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(r.position, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(r.normal, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(r.uv, 2));
  geometry.setAttribute("surface", new Float32BufferAttribute(r.surface, 1));
  geometry.computeBoundingSphere();
  return geometry;
}
