import { BufferGeometry, Material, Mesh, Object3D, Texture } from "three";

/**
 * Dispose exclusively owned static scene resources, once per identity. Do not pass
 * borrowed resources here (e.g. a model whose geometries belong to GeometryStore).
 */
export function disposeObjectResources(root: Object3D): void {
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  const textures = new Set<Texture>();
  root.traverse((object) => {
    const mesh = object as Mesh;
    if (mesh.geometry instanceof BufferGeometry) geometries.add(mesh.geometry);
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of list) {
      if (!(material instanceof Material)) continue;
      materials.add(material);
      for (const value of Object.values(material)) if (value instanceof Texture) textures.add(value);
    }
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  for (const texture of textures) texture.dispose();
}
