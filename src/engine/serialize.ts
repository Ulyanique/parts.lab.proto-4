import { Matrix4 } from "three";
import type { BuildResult, BuiltPart, Instance } from "./build";

export interface SerializedInstance extends Omit<Instance, "matrix"> {
  matrix: number[];
}

export interface SerializedBuildResult extends Omit<BuildResult, "instances"> {
  instances: SerializedInstance[];
}

/**
 * Сериализует `BuildResult` для передачи через `postMessage` между Web Worker и главным потоком.
 * Возвращает список уникальных `ArrayBuffer` для zero-copy передачи (`Transferable`).
 */
export function serializeBuildResult(res: BuildResult): {
  payload: SerializedBuildResult;
  transferables: Transferable[];
} {
  const seenParts = new Set<BuiltPart>();
  const transferSet = new Set<ArrayBuffer>();

  for (const ins of res.instances) {
    if (seenParts.has(ins.part)) continue;
    seenParts.add(ins.part);
    for (const body of ins.part.bodies) {
      if (body.mesh.pos.buffer instanceof ArrayBuffer) transferSet.add(body.mesh.pos.buffer);
      if (body.mesh.idx.buffer instanceof ArrayBuffer) transferSet.add(body.mesh.idx.buffer);
      if (body.mesh.surface?.buffer instanceof ArrayBuffer) transferSet.add(body.mesh.surface.buffer);
    }
  }

  const payload: SerializedBuildResult = {
    ...res,
    instances: res.instances.map((ins) => ({
      ...ins,
      matrix: Array.from(ins.matrix.elements),
    })),
  };

  return { payload, transferables: Array.from(transferSet) };
}

/** Восстанавливает `BuildResult` (включая `Matrix4`) из сериализованного ответа воркера */
export function deserializeBuildResult(raw: SerializedBuildResult): BuildResult {
  return {
    ...raw,
    instances: raw.instances.map((ins) => ({
      ...ins,
      matrix: new Matrix4().fromArray(ins.matrix),
    })),
  };
}
