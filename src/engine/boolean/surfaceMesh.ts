import type { Mesh, ManifoldToplevel } from "manifold-3d";
import type { MeshData } from "../mesh";

/**
 * Preserve discrete process provenance as face IDs, not interpolated vertex properties.
 * Coplanar faces with different processes MUST retain their boundary. Constant vertex
 * properties alone can mix codes when the kernel simplifies a coplanar union.
 */
export function taggedInput(wasm: ManifoldToplevel, mesh: MeshData): Mesh {
  if (mesh.surface && mesh.surface.length !== mesh.idx.length / 3) throw new Error("surface: triangle count mismatch");
  return new wasm.Mesh({
    numProp: 3,
    vertProperties: Float32Array.from(mesh.pos),
    triVerts: Uint32Array.from(mesh.idx),
    faceID: Uint32Array.from(mesh.surface ?? new Uint8Array(mesh.idx.length / 3)),
  });
}

export function untagOutput(mesh: Mesh, withTags: boolean): MeshData {
  if (mesh.numProp !== 3) throw new Error(`surface: unexpected property count ${mesh.numProp}`);
  const output: MeshData = { pos: Float64Array.from(mesh.vertProperties), idx: Uint32Array.from(mesh.triVerts) };
  if (withTags) {
    if (mesh.faceID.length !== mesh.triVerts.length / 3 || mesh.faceID.some((code) => code > 255)) throw new Error("surface: invalid face provenance");
    output.surface = Uint8Array.from(mesh.faceID);
  }
  return output;
}
