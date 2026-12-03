import { describe, expect, it } from "vitest";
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
