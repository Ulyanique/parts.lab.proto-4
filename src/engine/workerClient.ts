import type { BooleanKernel } from "./boolean/types";
import { catalog } from "../catalog";
import { BuildResult, buildEntry, PartDef, Quality } from "./build";
import { deserializeBuildResult, SerializedBuildResult } from "./serialize";

interface WorkerResponse {
  reqId: number;
  ok: boolean;
  result?: SerializedBuildResult;
  error?: string;
}

interface Pending {
  resolve: (r: BuildResult) => void;
  reject: (e: Error) => void;
  cleanup: () => void;
}

export interface BuildOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

let worker: Worker | null = null;
let workerFailed = false;
let seq = 0;
let fallbackKernel: Promise<BooleanKernel> | undefined;
const pending = new Map<number, Pending>();
const abortError = () => new DOMException("Построение отменено", "AbortError");

/** A synchronous worker cannot handle a cancellation message while building. */
function resetWorker(error: Error) {
  const oldWorker = worker;
  worker = null;
  oldWorker?.terminate();
  for (const entry of pending.values()) {
    entry.cleanup();
    entry.reject(error);
  }
  pending.clear();
}

function getWorker(): Worker | null {
  if (workerFailed || typeof Worker === "undefined") return null;
  if (!worker) {
    try {
      const current = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
      worker = current;
      current.onmessage = (ev: MessageEvent<WorkerResponse>) => {
        if (worker !== current) return;
        const { reqId, ok, result, error } = ev.data;
        const entry = pending.get(reqId);
        if (!entry) return;
        pending.delete(reqId);
        entry.cleanup();
        try {
          if (!ok || !result) throw new Error(error || "Ошибка генерации в Web Worker");
          entry.resolve(deserializeBuildResult(result));
        } catch (e) {
          entry.reject(e instanceof Error ? e : new Error(String(e)));
        }
      };
      const fail = () => {
        if (worker === current) resetWorker(new Error("Web Worker недоступен; повторите построение"));
      };
      current.onerror = fail;
      current.onmessageerror = fail;
    } catch {
      workerFailed = true;
      return null;
    }
  }
  return worker;
}

/**
 * Abort/timeout terminates the shared worker (and rejects its pending requests).
 * The next request creates a fresh worker, never queues behind an obsolete build.
 * Without Worker, fallback is synchronous and cannot be interrupted once started.
 */
export function buildInWorker(
  def: PartDef,
  values: Record<string, any>,
  slots: Record<string, string>,
  quality: Quality,
  { signal, timeoutMs = 30000 }: BuildOptions = {},
): Promise<BuildResult> {
  if (signal?.aborted) return Promise.reject(abortError());
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) return Promise.reject(new Error("Некорректный тайм-аут Worker"));
  const w = getWorker();
  if (!w) {
    fallbackKernel ??= (typeof window === "undefined"
      ? import("./boolean/manifold").then((m) => m.createManifoldKernel())
      : import("./boolean/browser").then((m) => m.loadBrowserKernel()))
      .catch((error) => { fallbackKernel = undefined; throw error; });
    return fallbackKernel.then((kernel) => {
      if (signal?.aborted) throw abortError();
      return buildEntry(def, catalog, values, slots, quality, kernel);
    });
  }
  const reqId = ++seq;
  return new Promise<BuildResult>((resolve, reject) => {
    const abort = () => resetWorker(abortError());
    const timer = setTimeout(() => resetWorker(new Error("Превышено время построения модели")), timeoutMs);
    const cleanup = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    };
    pending.set(reqId, { resolve, reject, cleanup });
    signal?.addEventListener("abort", abort, { once: true });
    try {
      w.postMessage({ reqId, def, values, slots, quality });
    } catch (e) {
      pending.delete(reqId);
      cleanup();
      reject(new Error(`Не удалось отправить задание Worker: ${String(e)}`));
    }
  });
}
