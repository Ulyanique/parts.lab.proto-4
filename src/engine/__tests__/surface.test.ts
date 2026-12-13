import { beforeAll, describe, expect, it } from "vitest";
import { Matrix4 } from "three";
import { catalog } from "../../catalog";
import { parsePartJson } from "../../catalog/validate";
import { buildCatalog, buildEntry, type PartDef } from "../build";
import { createManifoldKernel } from "../boolean/manifold";
import type { BooleanKernel } from "../boolean/types";
import { flipMesh, mergeMeshes, signedVolume, toRenderData, transformMesh, type MeshData } from "../mesh";
import { extrude, revolve } from "../solids";
import { assignSurface } from "../surface/assign";
import { SURFACE_PROCESSES, surfaceCode, surfaceProcess } from "../surface/process";
import { compactMesh } from "../topology/compact";
import { auditMesh } from "../topology/audit";
import { deserializeBuildResult, serializeBuildResult } from "../serialize";

let kernel: BooleanKernel;
beforeAll(async () => { kernel = await createManifoldKernel(); });
const box = (x = 0) => extrude([[[x, 0], [x + 10, 0], [x + 10, 10], [x, 10]]], 0, 10);
const tag = (m: MeshData, all: Parameters<typeof surfaceCode>[0]) => assignSurface(m, { all });
const clean = (m: MeshData) => expect(auditMesh(m.pos, m.idx)).toMatchObject({ invalid: 0, openEdges: 0, nonManifoldEdges: 0, degenerate: 0, duplicateTriangles: 0, inconsistentWindingEdges: 0 });

/** Strip only visual rules from a resolved definition, leaving all numbers/expressions unchanged. */
function withoutSurface<T>(input: T): T {
  return JSON.parse(JSON.stringify(input, (key, value) => key === "surface" || key === "surfaceClip" ? undefined : value));
}

describe("parts.lab process code contract", () => {
  it("shares the twelve stable process codes with proto-3", () => {
    expect(SURFACE_PROCESSES).toEqual(["forged", "trimmed", "turned", "ground", "polished", "rolled", "tapped", "drawn", "stamped", "sheared", "molded", "milled"]);
    expect(surfaceProcess(0)).toBeNull();
    expect(surfaceProcess(255)).toBeNull();
    SURFACE_PROCESSES.forEach((p, i) => {
      expect(surfaceCode(p)).toBe(i + 1);
      expect(surfaceProcess(i + 1)).toBe(p);
    });
  });

  it("classifies local end/side/chamfer without touching geometry", () => {
    const mesh = revolve([[0, 0], [4, 0], [5, 1], [5, 5], [0, 5]], 32);
    const out = assignSurface(mesh, { end: "forged", side: "drawn", chamfer: "turned" });
    expect(new Set(out.surface)).toEqual(new Set([1, 8, 3]));
    expect(out.pos).toBe(mesh.pos); expect(out.idx).toBe(mesh.idx);
    expect(mesh.surface).toBeUndefined();
    const override = assignSurface(out, { end: "ground" });
    expect(new Set(override.surface)).toEqual(new Set([4, 8, 3]));
    expect(new Set(out.surface)).toContain(1);
  });

  it("recognizes flats by explicit apothem, not every cylinder as trimmed", () => {
    const m = extrude([[[-5, -5], [5, -5], [5, 5], [-5, 5]]], 0, 4);
    const out = assignSurface(m, { all: "forged", clip: "trimmed" }, 5);
    expect(new Set(out.surface)).toEqual(new Set([1, 2]));
    expect(() => assignSurface(m, {}, NaN)).toThrow(/surfaceClip/);
    expect(() => assignSurface({ ...m, surface: new Uint8Array(1) }, {})).toThrow(/count mismatch/);
  });

  it("preserves labels through reflection, rotation and mixed tagged/plain merges", () => {
    const a = tag(box(), "ground"), b = box(20);
    const mirror = transformMesh(a, new Matrix4().makeScale(-1, 1, 1));
    expect(mirror.surface).toEqual(a.surface);
    expect(signedVolume(mirror)).toBeCloseTo(1000);
    expect(flipMesh(a).surface).toEqual(a.surface);
    const rotated = transformMesh(a, new Matrix4().makeRotationX(0.7));
    expect(rotated.surface).toEqual(a.surface);
    const merged = mergeMeshes([rotated, b]);
    expect([...merged.surface!.slice(0, a.idx.length / 3)]).toEqual([...a.surface!]);
    expect([...merged.surface!.slice(a.idx.length / 3)]).toEqual(Array(b.idx.length / 3).fill(0));
    expect(mergeMeshes([b]).surface).toBeUndefined();
  });

  it("drops the matching tag when compaction drops a collapsed triangle", () => {
    const m = { pos: Float64Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0, 1e-8, 0, 0]), idx: Uint32Array.from([3, 0, 1, 0, 1, 2]), surface: Uint8Array.from([3, 4]) };
    const out = compactMesh(m, 1e-7);
    expect([...out.surface!]).toEqual([4]);
    expect([...m.surface]).toEqual([3, 4]);
    const rd = toRenderData(m);
    expect([...rd.surface]).toEqual([4, 4, 4]);
  });

  it("keeps render labels flat across triangle corners and gives unmarked geometry zero", () => {
    const m = assignSurface(box(), { end: "ground", side: "turned" }), rd = toRenderData(m);
    expect(rd.surface.length).toBe(rd.position.length / 3);
    for (let t = 0; t < m.idx.length / 3; t++) expect([...rd.surface.slice(3 * t, 3 * t + 3)]).toEqual(Array(3).fill(m.surface![t]));
    expect(new Set(toRenderData(box()).surface)).toEqual(new Set([0]));
    expect(() => toRenderData({ ...m, surface: new Uint8Array(1) })).toThrow(/count mismatch/);
  });
});

describe("boolean provenance with discrete face IDs", () => {
  it.each(["subtract", "intersect", "union"] as const)("%s preserves process provenance and clean topology", (op) => {
    const a = tag(box(), "forged"), b = tag(box(5), "milled");
    const before = structuredClone([a, b]);
    const out = kernel[op](a, [b]);
    expect(out.surface).toHaveLength(out.idx.length / 3);
    expect(new Set(out.surface)).toEqual(new Set([1, 12]));
    expect(signedVolume(out)).toBeCloseTo(op === "union" ? 1500 : 500, 3);
    clean(out); expect([a, b]).toEqual(before);
  });

  it("retains the cutter's process on a subtracted bore, including a nested boolean", () => {
    const hole = tag(revolve([[0, -1], [2, -1], [2, 11], [0, 11]], 32), "tapped");
    const centered = transformMesh(tag(box(), "forged"), new Matrix4().makeTranslation(-5, -5, 0));
    const out = kernel.subtract(centered, [hole]);
    clean(out);
    for (let t = 0; t < out.idx.length / 3; t++) {
      const rMax = Math.max(...[0, 1, 2].map((k) => { const v = 3 * out.idx[3 * t + k]; return Math.hypot(out.pos[v], out.pos[v + 1]); }));
      expect(out.surface![t]).toBe(rMax < 2.01 ? 7 : 1);
    }
    const again = kernel.intersect(out, [centered]);
    clean(again);
    expect(new Set(again.surface)).toEqual(new Set([1, 7]));
  });

  it("keeps unknown process zero and leaves the plain kernel path untouched", () => {
    expect(kernel.union(box(), [box(5)]).surface).toBeUndefined();
    const out = kernel.union(tag(box(), "turned"), [box(5)]);
    expect(new Set(out.surface)).toEqual(new Set([3, 0])); clean(out);
    expect(kernel.intersect(tag(box(), "turned"), [box(20)]).idx).toHaveLength(0);
    expect(() => kernel.union({ ...box(), surface: new Uint8Array(1) }, [box(5)])).toThrow(/count mismatch/);
    clean(kernel.union(tag(box(), "turned"), [box(5)]));
  });
});

const selected = ["iso4017", "iso4014", "iso4032", "iso4035", "iso7089", "dgbb_inner", "dgbb_outer", "ball", "iso2338", "iso7090"];
describe("explicit catalog assumptions, not geometry/material inference", () => {
  it.each(selected)("%s: process tags do not change positions, indices, mass or normals", (id) => {
    const def = catalog.parts[id], plainDef = withoutSurface(def);
    const plain = buildCatalog({ parts: [plainDef], materials: catalog.materials, tables: Object.values(catalog.tables), lists: catalog.lists, categories: catalog.categories });
    for (const quality of ["draft", "standard", "fine"] as const) {
      const a = buildEntry(def, catalog, {}, {}, quality, kernel), b = buildEntry(plainDef, plain, {}, {}, quality, kernel);
      expect(a.mass).toBe(b.mass); expect(a.volume).toBe(b.volume);
      a.instances[0].part.bodies.forEach((body, i) => {
        const other = b.instances[0].part.bodies[i].mesh;
        expect(body.mesh.pos).toEqual(other.pos); expect(body.mesh.idx).toEqual(other.idx);
        expect(body.mesh.surface).toHaveLength(body.mesh.idx.length / 3);
        expect([...body.mesh.surface!].every((c) => c > 0 && c <= 12)).toBe(true);
        expect(toRenderData(body.mesh).normal).toEqual(toRenderData(other).normal);
      });
    }
  });

  it("does not turn a washer just because its mesh was built with revolve", () => {
    const result = buildEntry(catalog.parts.iso7089, catalog, {}, {}, "draft", kernel);
    expect(new Set(result.instances[0].part.bodies[0].mesh.surface)).toEqual(new Set([9, 10]));
    const bolt = buildEntry(catalog.parts.iso4017, catalog, {}, {}, "draft", kernel);
    expect(new Set(bolt.instances[0].part.bodies[0].mesh.surface)).toEqual(new Set([1, 2]));
    expect(new Set(bolt.instances[0].part.bodies.at(-1)!.mesh.surface)).toEqual(new Set([6]));
  });

  it("round-trips process buffers through real transferable structured clone without duplication", () => {
    const result = buildEntry(catalog.parts.iso4032, catalog, {}, {}, "draft", kernel);
    result.instances.push(result.instances[0]);
    const original = result.instances[0].part.bodies.map((body) => body.mesh.surface!.slice());
    const { payload, transferables } = serializeBuildResult(result);
    expect(new Set(transferables).size).toBe(transferables.length);
    const cloned = structuredClone(payload, { transfer: transferables });
    const restored = deserializeBuildResult(cloned);
    restored.instances[0].part.bodies.forEach((body, i) => {
      expect(body.mesh.surface).toEqual(original[i]);
      expect(result.instances[0].part.bodies[i].mesh.surface!.byteLength).toBe(0);
    });
    expect(restored.instances[0].part).toBe(restored.instances[1].part);
  });

  it("rejects unknown processes/rule names in the JSON editor schema", () => {
    const def = structuredClone(catalog.parts.iso7089) as PartDef;
    def.bodies![0].solid.surface = { all: "made-up" };
    expect(() => parsePartJson(JSON.stringify(def), catalog, def.id)).toThrow();
    def.bodies![0].solid.surface = { typo: "ground" };
    expect(() => parsePartJson(JSON.stringify(def), catalog, def.id)).toThrow();
  });
});
