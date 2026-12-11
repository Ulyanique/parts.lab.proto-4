import type { BufferGeometry } from "three";
import type { MeshData } from "../../engine/mesh";
import { geometryOf } from "../render";

/**
 * One store per viewer. A body, its cap and repeated assembly instances borrow the
 * same geometry. A new model keeps common meshes (e.g. recolor), releases the rest.
 * CPU render data may be shared; GPU BufferGeometry ownership is never global.
 */
export class GeometryStore {
  private geometries = new Map<MeshData, BufferGeometry>();

  constructor(private readonly create = geometryOf) {}

  select(meshes: Iterable<MeshData>): void {
    const next = new Map<MeshData, BufferGeometry>();
    const created: BufferGeometry[] = [];
    try {
      for (const mesh of meshes) {
        if (next.has(mesh)) continue;
        let geometry = this.geometries.get(mesh);
        if (!geometry) { geometry = this.create(mesh); created.push(geometry); }
        next.set(mesh, geometry);
      }
    } catch (error) {
      for (const geometry of created) geometry.dispose();
      throw error;
    }
    for (const [mesh, geometry] of this.geometries) {
      if (!next.has(mesh)) geometry.dispose();
    }
    this.geometries = next;
  }

  get(mesh: MeshData): BufferGeometry {
    const geometry = this.geometries.get(mesh);
    if (!geometry) throw new Error("[GeometryStore] mesh is not selected");
    return geometry;
  }

  dispose(): void {
    for (const geometry of this.geometries.values()) geometry.dispose();
    this.geometries.clear();
  }
}
