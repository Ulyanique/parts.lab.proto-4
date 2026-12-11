import fs from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { buildCatalog, buildEntry, type Quality } from "../build";
import type { BooleanKernel } from "../boolean/types";
import { createManifoldKernel } from "../boolean/manifold";
import { DEFAULT_CREASE_DEG, toRenderData, type RenderData } from "../mesh";
import { revolve } from "../solids";

const read = (file: string) => JSON.parse(fs.readFileSync(`src/catalog/${file}`, "utf8"));
const catalog = buildCatalog({
  parts: fs.readdirSync("src/catalog/parts").filter((file) => file.endsWith(".json")).map((file) => read(`parts/${file}`)),
  tables: fs.readdirSync("src/catalog/tables").filter((file) => file.endsWith(".json")).map((file) => read(`tables/${file}`)),
  materials: read("materials.json"), lists: read("lists.json"), categories: read("categories.json"),
});

function planarCapError(data: RenderData, z: number, sign = 1) {
  let corners = 0, maxError = 0;
  for (let t = 0; t < data.position.length; t += 9) {
    if (![2, 5, 8].every((offset) => Math.abs(data.position[t + offset] - z) < 1e-5)) continue;
    for (let k = 0; k < 3; k++) {
      const j = t + 3 * k;
      maxError = Math.max(maxError, Math.hypot(data.normal[j], data.normal[j + 1], data.normal[j + 2] - sign));
      corners++;
    }
  }
  return { corners, maxError };
}

/** Compare the outer conical chamfer with its analytic normal, excluding the inner bore. */
function outerChamferError(data: RenderData, top: number) {
  let corners = 0, maxError = 0;
  const p = data.position, n = data.normal, nz = Math.cos(Math.PI / 6);
  for (let t = 0; t < p.length; t += 9) {
    const ux = p[t + 3] - p[t], uy = p[t + 4] - p[t + 1], uz = p[t + 5] - p[t + 2];
    const vx = p[t + 6] - p[t], vy = p[t + 7] - p[t + 1], vz = p[t + 8] - p[t + 2];
    const fx = uy * vz - uz * vy, fy = uz * vx - ux * vz, fz = ux * vy - uy * vx;
    const length = Math.hypot(fx, fy, fz), angle = Math.atan2(p[t + 1], p[t]);
    if (p[t + 2] < top / 2 || Math.abs(fz / length - nz) > 0.002 || (fx * Math.cos(angle) + fy * Math.sin(angle)) / length < 0.4) continue;
    for (let k = 0; k < 3; k++) {
      const j = t + k * 3, theta = Math.atan2(p[j + 1], p[j]);
      const dot = n[j] * Math.cos(theta) * 0.5 + n[j + 1] * Math.sin(theta) * 0.5 + n[j + 2] * nz;
      maxError = Math.max(maxError, Math.acos(Math.max(-1, Math.min(1, dot))) * 180 / Math.PI);
      corners++;
    }
  }
  return { corners, maxError };
}

describe("machined-surface shading regression", () => {
  let kernel: BooleanKernel;
  beforeAll(async () => { kernel = await createManifoldKernel(); });

  it("does not blend a 30-degree chamfer into its planar cap (32-degree regression)", () => {
    const top = 1 + 0.5 * Math.tan(Math.PI / 6);
    const mesh = revolve([[0, 0], [2, 0], [2, 1], [1.5, top], [0, top]], 48);
    expect(DEFAULT_CREASE_DEG).toBe(28); // Shared policy with proto-3, not an aesthetic material hack.
    expect(planarCapError(toRenderData(mesh, 32), top).maxError).toBeGreaterThan(0.1);
    const fixed = planarCapError(toRenderData(mesh), top);
    expect(fixed.corners).toBeGreaterThan(0);
    expect(fixed.maxError).toBeLessThan(1e-5);
  });

  it("still smooths round surfaces instead of hiding the issue with global flat shading", () => {
    const data = toRenderData(revolve([[0, 0], [3, 0], [3, 2], [0, 2]], 48));
    let corners = 0;
    for (let t = 0; t < data.position.length; t += 9) {
      const heights = [data.position[t + 2], data.position[t + 5], data.position[t + 8]];
      if (Math.max(...heights) === Math.min(...heights)) continue;
      for (let k = 0; k < 3; k++) {
        const j = t + k * 3, theta = Math.atan2(data.position[j + 1], data.position[j]);
        const dot = data.normal[j] * Math.cos(theta) + data.normal[j + 1] * Math.sin(theta);
        expect(dot).toBeGreaterThan(Math.cos(2 * Math.PI / 180));
        corners++;
      }
    }
    expect(corners).toBeGreaterThan(0);
  });

  const cases = ["iso4017", "iso4032"].flatMap((id) => ["M3", "M10", "M30"].flatMap((size) =>
    (["draft", "standard", "fine"] as Quality[]).map((quality) => ({ id, size, quality }))));
  it.each(cases)("keeps $id $size $quality caps flat and the conical chamfer smooth", ({ id, size, quality }) => {
    const result = buildEntry(catalog.parts[id], catalog, { size }, {}, quality, kernel);
    const mesh = result.instances[0].part.bodies[0].mesh;
    const positions = mesh.pos.slice(), indices = mesh.idx.slice();
    const data = toRenderData(mesh), legacy = toRenderData(mesh, 32);
    const top = result.resolved.scope[id === "iso4017" ? "k" : "m"];
    const cap = planarCapError(data, top), bottom = planarCapError(data, 0, -1);
    expect(cap.corners).toBeGreaterThan(0);
    expect(bottom.corners).toBeGreaterThan(0);
    expect(cap.maxError).toBeLessThan(1e-5);
    expect(bottom.maxError).toBeLessThan(1e-5);
    const chamfer = outerChamferError(data, top);
    expect(chamfer.corners).toBeGreaterThan(0);
    expect(chamfer.maxError).toBeLessThan(2);
    // Normal policy only: do not move, weld, simplify or retriangulate the model.
    expect(data.position).toEqual(legacy.position);
    expect(data.uv).toEqual(legacy.uv);
    expect(mesh.pos).toEqual(positions);
    expect(mesh.idx).toEqual(indices);
    for (let j = 0; j < data.normal.length; j += 3) expect(Math.hypot(...data.normal.subarray(j, j + 3))).toBeCloseTo(1, 5);
  });
});
