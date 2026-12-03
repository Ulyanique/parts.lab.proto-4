import { BufferGeometry, Float32BufferAttribute } from "three";
import { MeshData, RenderData, toRenderData } from "../engine/mesh";

const rdCache = new WeakMap<MeshData, RenderData>();
const geoCache = new WeakMap<MeshData, BufferGeometry>();

/** Нормали с изломами + UV (кэшируется на объект сетки) */
export function renderDataOf(m: MeshData): RenderData {
  let r = rdCache.get(m);
  if (!r) {
    r = toRenderData(m);
    rdCache.set(m, r);
  }
  return r;
}

export function geometryOf(m: MeshData): BufferGeometry {
  let g = geoCache.get(m);
  if (!g) {
    const r = renderDataOf(m);
    g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(r.position, 3));
    g.setAttribute("normal", new Float32BufferAttribute(r.normal, 3));
    g.setAttribute("uv", new Float32BufferAttribute(r.uv, 2));
    g.computeBoundingSphere();
    geoCache.set(m, g);
  }
  return g;
}
