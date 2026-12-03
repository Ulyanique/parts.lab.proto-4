import { catalog } from "../catalog";
import { BuildResult, buildEntry, PartDef, Quality } from "./build";
import { deserializeBuildResult, SerializedBuildResult } from "./serialize";

interface WorkerResponse {
  reqId: number;
  ok: boolean;
  result?: SerializedBuildResult;
  error?: string;
}

let worker: Worker | null = null;
let workerFailed = false;
let seq = 0;

const pending = new Map<
  number,
  { resolve: (r: BuildResult) => void; reject: (e: Error) => void }
>();

function getWorker(): Worker | null {
  if (workerFailed || typeof Worker === "undefined") return null;
  if (!worker) {
    try {
      worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (ev: MessageEvent<WorkerResponse>) => {
        const { reqId, ok, result, error } = ev.data;
        const entry = pending.get(reqId);
        if (!entry) return;
        pending.delete(reqId);
        if (ok && result) entry.resolve(deserializeBuildResult(result));
        else entry.reject(new Error(error || "Ошибка генерации в Web Worker"));
      };
      worker.onerror = () => {
        workerFailed = true;
        worker?.terminate();
        worker = null;
        for (const [, entry] of pending) {
          entry.reject(new Error("Web Worker недоступен"));
        }
        pending.clear();
      };
    } catch {
      workerFailed = true;
      return null;
    }
  }
  return worker;
}

/**
 * Строит геометрию детали в Web Worker (не блокируя UI и 3D-камеру).
 * При недоступности Worker автоматически откатывается на синхронный `buildEntry`.
 */
export function buildInWorker(
  def: PartDef,
  values: Record<string, any>,
  slots: Record<string, string>,
  quality: Quality,
): Promise<BuildResult> {
  const w = getWorker();
  if (!w) {
    return Promise.resolve().then(() => buildEntry(def, catalog, values, slots, quality));
  }
  const reqId = ++seq;
  return new Promise<BuildResult>((resolve, reject) => {
    pending.set(reqId, { resolve, reject });
    w.postMessage({ reqId, def, values, slots, quality });
  });
}
