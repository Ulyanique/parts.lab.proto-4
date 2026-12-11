import { taggedInput, untagOutput } from "./surfaceMesh";
import Module, { type Manifold, type ManifoldToplevel } from "manifold-3d";
import { auditMesh } from "../topology/audit";
import { compactMesh } from "../topology/compact";
import type { MeshData } from "../mesh";
import type { BooleanKernel } from "./types";

/** Adapted from proto-3's explicit kernel port; all WASM objects have scoped ownership. */
export async function createManifoldKernel(options: { wasmBinary?: Uint8Array } = {}): Promise<BooleanKernel> {
  const config = options.wasmBinary
    ? ({ wasmBinary: options.wasmBinary } as unknown as Parameters<typeof Module>[0])
    : undefined;
  const wasm = await Module(config);
  wasm.setup();
  return new ManifoldKernel(wasm);
}

// Eight Float32 ULPs at unit scale; never silently simplify beyond 1 μm.
const FLOAT32_RELATIVE_TOLERANCE = 2 ** -20;
const MAX_BOOLEAN_TOLERANCE_MM = 1e-3;

class ManifoldKernel implements BooleanKernel {
  readonly id = "manifold-3d";
  constructor(private readonly wasm: ManifoldToplevel) {}

  subtract(a: MeshData, bs: readonly MeshData[]) { return this.apply("difference", a, bs); }
  intersect(a: MeshData, bs: readonly MeshData[]) { return this.apply("intersection", a, bs); }
  union(a: MeshData, bs: readonly MeshData[]) { return this.apply("union", a, bs); }

  private apply(op: "difference" | "intersection" | "union", a: MeshData, bs: readonly MeshData[]): MeshData {
    const owned: Manifold[] = [];
    try {
      // Convert inside try: conversion of operand N may fail after previous allocations.
      const withTags = [a, ...bs].some((mesh) => mesh.surface !== undefined);
      const operands = [a, ...bs].map((mesh, i) => {
        try {
          const input = withTags ? taggedInput(this.wasm, mesh) : new this.wasm.Mesh({
            numProp: 3, vertProperties: Float32Array.from(mesh.pos), triVerts: Uint32Array.from(mesh.idx),
          });
          const solid = new this.wasm.Manifold(input);
          owned.push(solid);
          if (solid.status() !== "NoError") throw new Error(solid.status());
          return solid;
        } catch (e) {
          throw new Error(`CSG ${op}: operand ${i + 1} is not an oriented manifold (${String(e)})`);
        }
      });
      let result = operands[0];
      for (const operand of operands.slice(1)) {
        result = this.wasm.Manifold[op](result, operand);
        owned.push(result);
      }
      if (result.status() !== "NoError") throw new Error(`CSG ${op}: ${result.status()}`);
      if (result.isEmpty()) return { pos: new Float64Array(0), idx: new Uint32Array(0) };
      // Manifold computes in doubles, but MeshGL stores Float32 positions. Collapse
      // sub-Float32 slivers in the kernel *before* export, not in the quality gate.
      const bounds = result.boundingBox();
      const scale = Math.max(1, ...bounds.min.map(Math.abs), ...bounds.max.map(Math.abs));
      const tolerance = scale * FLOAT32_RELATIVE_TOLERANCE;
      if (tolerance > MAX_BOOLEAN_TOLERANCE_MM) throw new Error("CSG: Float32 precision budget exceeded; recenter or reduce the model scale");
      // asOriginal() resets face provenance; use it only for the legacy plain path.
      if (!withTags) { result = result.asOriginal(); owned.push(result); }
      result = result.setTolerance(tolerance);
      owned.push(result);
      const mesh = result.getMesh();
      const output = compactMesh(untagOutput(mesh, withTags), tolerance);
      const audit = auditMesh(output.pos, output.idx);
      if (!audit.triangles || audit.invalid || audit.openEdges || audit.nonManifoldEdges || audit.inconsistentWindingEdges || audit.degenerate || audit.duplicateTriangles) {
        throw new Error(`CSG ${op}: invalid result ${JSON.stringify(audit)}`);
      }
      return output;
    } finally {
      for (const solid of owned) solid.delete();
    }
  }
}
