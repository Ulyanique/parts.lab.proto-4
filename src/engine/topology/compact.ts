import type { MeshData } from "../mesh";

/**
 * Re-index nearby positions after the Float32 WASM boundary. Never fills holes.
 * Every retained position is an original vertex; displacement is bounded by tolerance.
 * Only triangles collapsed to repeated indices are removed; all other defects remain
 * visible to the independent audit (and cause the kernel adapter to reject the result).
 */
export function compactMesh(mesh: MeshData, tolerance: number): MeshData {
  if (!(tolerance > 0) || !Number.isFinite(tolerance)) throw new Error("compactMesh: invalid tolerance");
  if (mesh.pos.length % 3 || mesh.idx.length % 3 || mesh.idx.some((i) => i >= mesh.pos.length / 3)) throw new Error("compactMesh: invalid buffers");
  if (mesh.surface && mesh.surface.length !== mesh.idx.length / 3) throw new Error("surface: triangle count mismatch");
  const positions: number[] = [];
  const remap = new Uint32Array(mesh.pos.length / 3);
  const buckets = new Map<string, number[]>();
  for (let i = 0; i < remap.length; i++) {
    const xyz = [mesh.pos[3 * i], mesh.pos[3 * i + 1], mesh.pos[3 * i + 2]];
    if (!xyz.every(Number.isFinite)) throw new Error("compactMesh: non-finite position");
    const [x, y, z] = xyz.map((v) => Math.floor(v / tolerance));
    let found = -1;
    for (let dx = -1; dx <= 1 && found < 0; dx++) {
      for (let dy = -1; dy <= 1 && found < 0; dy++) {
        for (let dz = -1; dz <= 1 && found < 0; dz++) {
          for (const j of buckets.get(`${x + dx},${y + dy},${z + dz}`) ?? []) {
            if (Math.hypot(...xyz.map((v, k) => v - positions[3 * j + k])) <= tolerance) { found = j; break; }
          }
        }
      }
    }
    if (found < 0) {
      found = positions.length / 3;
      positions.push(...xyz);
      const key = `${x},${y},${z}`;
      const bucket = buckets.get(key) ?? [];
      bucket.push(found);
      buckets.set(key, bucket);
    }
    remap[i] = found;
  }
  const triangles: number[] = [];
  const surface: number[] = [];
  for (let i = 0; i < mesh.idx.length; i += 3) {
    const [a, b, c] = [remap[mesh.idx[i]], remap[mesh.idx[i + 1]], remap[mesh.idx[i + 2]]];
    if (a !== b && b !== c && a !== c) {
      triangles.push(a, b, c);
      if (mesh.surface) surface.push(mesh.surface[i / 3]);
    }
  }
  return { pos: Float64Array.from(positions), idx: Uint32Array.from(triangles), ...(mesh.surface ? { surface: Uint8Array.from(surface) } : {}) };
}
