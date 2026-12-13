/** Portable parts.lab topology audit: coordinates in mm, indexed triangles, no Three.js. */
export interface MeshAudit {
  triangles: number;
  edges: number;
  openEdges: number;
  nonManifoldEdges: number;
  inconsistentWindingEdges: number;
  degenerate: number;
  duplicateTriangles: number;
  invalid: number;
}

/**
 * By default inspect the supplied topology, without merging nearby distinct vertices.
 * A positive tolerance enables the grid-weld diagnostic used by proto-3 (not a repair).
 */
export function auditMesh(
  positions: ArrayLike<number>,
  indices: ArrayLike<number>,
  tolerance = 0,
): MeshAudit {
  if (!Number.isFinite(tolerance) || tolerance < 0) throw new Error("auditMesh: invalid tolerance");
  const report: MeshAudit = {
    triangles: Math.floor(indices.length / 3), edges: 0, openEdges: 0, nonManifoldEdges: 0,
    inconsistentWindingEdges: 0, degenerate: 0, duplicateTriangles: 0, invalid: 0,
  };
  if (positions.length % 3 || indices.length % 3) report.invalid++;
  const count = Math.floor(positions.length / 3);
  const ids = new Uint32Array(count);
  const cells = new Map<string, number>();
  for (let i = 0; i < count; i++) {
    const xyz = [positions[3 * i], positions[3 * i + 1], positions[3 * i + 2]];
    if (!xyz.every(Number.isFinite)) report.invalid++;
    if (!tolerance) { ids[i] = i; continue; }
    const key = xyz.map((v) => Math.round(v / tolerance)).join(",");
    let id = cells.get(key);
    if (id === undefined) { id = cells.size; cells.set(key, id); }
    ids[i] = id;
  }
  const edges = new Map<string, { count: number; direction: number }>();
  const faces = new Set<string>();
  for (let t = 0; t + 2 < indices.length; t += 3) {
    const raw = [indices[t], indices[t + 1], indices[t + 2]];
    if (raw.some((i) => !Number.isInteger(i) || i < 0 || i >= count)) { report.invalid++; continue; }
    const [a, b, c] = raw.map((i) => ids[i]);
    if (a === b || b === c || a === c || zeroArea(positions, raw)) { report.degenerate++; continue; }
    const face = [a, b, c].sort((u, v) => u - v).join(",");
    if (faces.has(face)) report.duplicateTriangles++;
    faces.add(face);
    for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      const key = u < v ? `${u},${v}` : `${v},${u}`;
      const edge = edges.get(key) ?? { count: 0, direction: 0 };
      edge.count++;
      edge.direction += u < v ? 1 : -1;
      edges.set(key, edge);
    }
  }
  report.edges = edges.size;
  for (const edge of edges.values()) {
    if (edge.count === 1) report.openEdges++;
    else if (edge.count > 2) report.nonManifoldEdges++;
    else if (edge.direction !== 0) report.inconsistentWindingEdges++;
  }
  return report;
}

function zeroArea(p: ArrayLike<number>, [a, b, c]: number[]): boolean {
  const u = [0, 1, 2].map((k) => p[3 * b + k] - p[3 * a + k]);
  const v = [0, 1, 2].map((k) => p[3 * c + k] - p[3 * a + k]);
  return u[1] * v[2] - u[2] * v[1] === 0 && u[2] * v[0] - u[0] * v[2] === 0 && u[0] * v[1] - u[1] * v[0] === 0;
}
