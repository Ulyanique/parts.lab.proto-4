/// <reference lib="webworker" />
import { loadBrowserKernel } from "./boolean/browser";
import { catalog } from "../catalog";
import { buildEntry, PartDef, Quality } from "./build";
import { serializeBuildResult } from "./serialize";

export interface WorkerRequest {
  reqId: number;
  def: PartDef;
  values: Record<string, any>;
  slots: Record<string, string>;
  quality: Quality;
}

let kernel: ReturnType<typeof loadBrowserKernel> | undefined;

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const { reqId, def, values, slots, quality } = event.data;
  try {
    const result = buildEntry(def, catalog, values, slots, quality, await (kernel ??= loadBrowserKernel()));
    const { payload, transferables } = serializeBuildResult(result);
    self.postMessage({ reqId, ok: true, result: payload }, transferables);
  } catch (e) {
    self.postMessage({ reqId, ok: false, error: (e as Error).message });
  }
};
