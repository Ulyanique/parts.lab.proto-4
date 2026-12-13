import type { MeshData } from "../mesh";
import { surfaceCode, type SurfaceProcess } from "./process";

/** Same classes/codes as proto-3; classification is in node-local Z-up before its transform. */
export interface SurfaceRules {
  all?: SurfaceProcess;
  end?: SurfaceProcess;
  side?: SurfaceProcess;
  chamfer?: SurfaceProcess;
  clip?: SurfaceProcess;
}

/** Explicit rules only: a revolve is not evidence that the real part was turned. */
export function assignSurface(mesh: MeshData, rules: SurfaceRules, clipApothem?: number): MeshData {
  if (clipApothem !== undefined && !(Number.isFinite(clipApothem) && clipApothem > 0)) throw new Error("surfaceClip: expected positive finite apothem");
  if (mesh.surface && mesh.surface.length !== mesh.idx.length / 3) throw new Error("surface: triangle count mismatch");
  const codes = Object.fromEntries(Object.entries(rules).map(([key, value]) => [key, surfaceCode(value)]));
  const tags = mesh.surface?.slice() ?? new Uint8Array(mesh.idx.length / 3);
  const p = mesh.pos, ix = mesh.idx;
  for (let t = 0; t < tags.length; t++) {
    const a = ix[3 * t] * 3, b = ix[3 * t + 1] * 3, c = ix[3 * t + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const z = Math.abs(nz) / (Math.hypot(nx, ny, nz) || 1);
    let cls: keyof SurfaceRules = z >= 0.95 ? "end" : z <= 0.05 ? "side" : "chamfer";
    if (clipApothem !== undefined && z < 1e-3) {
      const cx = (p[a] + p[b] + p[c]) / 3, cy = (p[a + 1] + p[b + 1] + p[c + 1]) / 3;
      const distance = Math.abs(cx * nx + cy * ny) / (Math.hypot(nx, ny) || 1);
      if (Math.abs(distance - clipApothem) < 1e-3 * Math.max(1, clipApothem)) cls = "clip";
    }
    tags[t] = codes[cls] ?? codes.all ?? tags[t];
  }
  return { ...mesh, surface: tags };
}
