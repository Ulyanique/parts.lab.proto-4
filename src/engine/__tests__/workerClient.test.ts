import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { catalog } from "../../catalog";
import { buildInWorker } from "../workerClient";

describe("engine/workerClient", () => {
  it("builds a catalog part cleanly via fallback when Worker is unavailable in Node", async () => {
    const def = catalog.parts["iso7089"];
    const res = await buildInWorker(def, {}, {}, "draft");
    expect(res.id).toBe("iso7089");
    expect(res.triangles).toBeGreaterThan(0);
    expect(res.volume).toBeGreaterThan(0);
    expect(res.mass).toBeGreaterThan(0);
  });
});


class FakeWorker {
  static instances: FakeWorker[] = [];
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  onmessageerror: (() => void) | null = null;
  postMessage = vi.fn();
  terminate = vi.fn();
  constructor() { FakeWorker.instances.push(this); }
}

const latestWorker = () => FakeWorker.instances[FakeWorker.instances.length - 1]!;
const def = catalog.parts.iso7089;

describe("worker lifecycle", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    FakeWorker.instances = [];
    vi.stubGlobal("Worker", FakeWorker);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("terminates obsolete work on abort and starts the next request in a fresh worker", async () => {
    const { buildInWorker: build } = await import("../workerClient");
    const controller = new AbortController();
    const first = build(def, {}, {}, "draft", { signal: controller.signal });
    const rejected = expect(first).rejects.toMatchObject({ name: "AbortError" });
    const old = latestWorker();
    controller.abort();
    await rejected;
    expect(old.terminate).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
    const second = build(def, {}, {}, "draft");
    expect(latestWorker()).not.toBe(old);
    const failed = expect(second).rejects.toThrow("test failure");
    const reqId = latestWorker().postMessage.mock.calls[0][0].reqId;
    old.onmessage?.({ data: { reqId, ok: false, error: "obsolete" } });
    latestWorker().onmessage?.({ data: { reqId, ok: false, error: "test failure" } });
    await failed;
    expect(vi.getTimerCount()).toBe(0);
  });

  it("times out stalled workers and cleans up pending requests", async () => {
    const { buildInWorker: build } = await import("../workerClient");
    const result = build(def, {}, {}, "draft", { timeoutMs: 50 });
    const rejected = expect(result).rejects.toThrow("время построения");
    await vi.advanceTimersByTimeAsync(50);
    await rejected;
    expect(latestWorker().terminate).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("cleans up failed postMessage and malformed responses", async () => {
    const { buildInWorker: build } = await import("../workerClient");
    const first = build(def, {}, {}, "draft");
    const rejected = expect(first).rejects.toThrow();
    const reqId = latestWorker().postMessage.mock.calls[0][0].reqId;
    latestWorker().onmessage?.({ data: { reqId, ok: true, result: {} } });
    await rejected;
    latestWorker().postMessage.mockImplementationOnce(() => { throw new Error("clone failed"); });
    await expect(build(def, {}, {}, "draft")).rejects.toThrow("отправить задание");
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(["onerror", "onmessageerror"] as const)("rejects and resets on %s", async (event) => {
    const { buildInWorker: build } = await import("../workerClient");
    const result = build(def, {}, {}, "draft");
    const rejected = expect(result).rejects.toThrow("недоступен");
    latestWorker()[event]?.();
    await rejected;
    expect(latestWorker().terminate).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not create a worker for an already aborted request", async () => {
    const { buildInWorker: build } = await import("../workerClient");
    const controller = new AbortController();
    controller.abort();
    await expect(build(def, {}, {}, "draft", { signal: controller.signal })).rejects.toMatchObject({ name: "AbortError" });
    expect(FakeWorker.instances).toHaveLength(0);
  });
});
