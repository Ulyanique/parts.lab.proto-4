import type { BuildResult } from "./build";
import { edgeReport, triCount } from "./mesh";

/** Diagnostic, not a certification: edgeReport welds coordinates at 0.0001 mm. */
export function validateBuild(result: BuildResult): string[] {
  const issues = [...result.warnings.map((warning) => `warning: ${warning}`)];
  if (!Number.isFinite(result.mass) || result.mass <= 0) issues.push("mass must be finite and positive");
  if (!Number.isFinite(result.volume) || result.volume <= 0) issues.push("volume must be finite and positive");
  const bb = result.bbox;
  if (!bb || ![...bb.min, ...bb.max].every(Number.isFinite) || bb.min.some((v, i) => v > bb.max[i])) {
    issues.push("invalid bounding box");
  }
  if (!result.instances.length) issues.push("no instances");
  const seen = new Set();
  for (const instance of result.instances) {
    if (!instance.matrix.elements.every(Number.isFinite)) issues.push(`${instance.name}: invalid transform`);
    if (seen.has(instance.part)) continue;
    seen.add(instance.part);
    if (!instance.part.bodies.length) issues.push(`${instance.name}: no bodies`);
    for (const body of instance.part.bodies) {
      const prefix = `${instance.partId}/${body.name}`;
      const { pos, idx } = body.mesh;
      if (!Number.isFinite(body.volume) || body.volume <= 0) issues.push(`${prefix}: invalid volume`);
      if (!triCount(body.mesh)) issues.push(`${prefix}: empty mesh`);
      if (pos.length % 3 || idx.length % 3 || !pos.every(Number.isFinite) || idx.some((i) => i >= pos.length / 3)) {
        issues.push(`${prefix}: invalid mesh buffers`);
        continue;
      }
      const edges = edgeReport(body.mesh);
      if (edges.open) issues.push(`${prefix}: open=${edges.open}`);
      if (edges.nonManifold) issues.push(`${prefix}: nonManifold=${edges.nonManifold}`);
    }
  }
  return issues;
}

export function catalogExitCode(errors: number, geometryFailures: number, reportOnly: boolean): number {
  return errors > 0 || (!reportOnly && geometryFailures > 0) ? 1 : 0;
}
