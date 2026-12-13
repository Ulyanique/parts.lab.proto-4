import type { MeshData } from "../mesh";

export type BooleanMode = "subtract" | "intersect" | "union";

/** parts.lab BooleanKernel port, aligned with proto-3; data-only geometry adapter. */
export interface BooleanKernel {
  readonly id: string;
  subtract(a: MeshData, bs: readonly MeshData[]): MeshData;
  intersect(a: MeshData, bs: readonly MeshData[]): MeshData;
  union(a: MeshData, bs: readonly MeshData[]): MeshData;
}
