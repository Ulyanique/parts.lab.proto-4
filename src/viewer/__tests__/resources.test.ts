import { describe, expect, it, vi } from "vitest";
import { BufferGeometry, CanvasTexture, Group, Mesh, MeshBasicMaterial, Plane, Texture } from "three";
import type { MaterialDef } from "../../engine/build";
import { extrude } from "../../engine/solids";
import { geometryOf } from "../render";
import { GeometryStore } from "../resources/GeometryStore";
import { MaterialLib } from "../resources/MaterialLib";
import { disposeObjectResources } from "../resources/dispose";

const box = () => extrude([[[0, 0], [1, 0], [1, 1], [0, 1]]], 0, 1);
const defs: Record<string, MaterialDef> = { steel_plain: { name: "Steel", color: "#aaaaaa", metalness: 1, roughness: 0.3, density: 7850, micro: "fine" } };

describe("viewer resource ownership", () => {
  it("does not globally share caller-owned GPU geometries", () => {
    const mesh = box();
    const a = geometryOf(mesh), b = geometryOf(mesh);
    expect(a).not.toBe(b);
    expect(a.getAttribute("position").array).toEqual(b.getAttribute("position").array);
    a.dispose(); b.dispose();
  });

  it("deduplicates instances/caps, retains recolored meshes and disposes obsolete models once", () => {
    const store = new GeometryStore();
    const a = box(), b = box();
    store.select([a, a]);
    const geometry = store.get(a), released = vi.fn();
    geometry.addEventListener("dispose", released);
    store.select([a]);
    expect(store.get(a)).toBe(geometry);
    expect(released).not.toHaveBeenCalled();
    store.select([b]);
    expect(released).toHaveBeenCalledTimes(1);
    expect(() => store.get(a)).toThrow(/not selected/);
    const last = vi.fn(); store.get(b).addEventListener("dispose", last);
    store.dispose(); store.dispose();
    expect(last).toHaveBeenCalledTimes(1);
    expect(released).toHaveBeenCalledTimes(1);
  });

  it("keeps viewers independent, and recreates geometry after remount", () => {
    const mesh = box(), first = new GeometryStore(), second = new GeometryStore();
    first.select([mesh]); second.select([mesh]);
    const original = first.get(mesh), other = second.get(mesh), disposed = vi.fn();
    other.addEventListener("dispose", disposed);
    first.dispose();
    expect(disposed).not.toHaveBeenCalled();
    first.select([mesh]);
    expect(first.get(mesh)).not.toBe(original);
    expect(second.get(mesh)).toBe(other);
    first.dispose(); second.dispose();
    expect(disposed).toHaveBeenCalledTimes(1);
  });

  it("cleans partial allocations on failure without losing the previous model", () => {
    const a = box(), b = box(), c = box();
    const create = vi.fn(geometryOf);
    const store = new GeometryStore(create);
    store.select([a]);
    const previous = store.get(a), temporary = geometryOf(b), disposed = vi.fn();
    temporary.addEventListener("dispose", disposed);
    create.mockReturnValueOnce(temporary).mockImplementationOnce(() => { throw new Error("allocation"); });
    expect(() => store.select([b, c])).toThrow("allocation");
    expect(store.get(a)).toBe(previous);
    expect(disposed).toHaveBeenCalledTimes(1);
    store.dispose();
  });

  it("owns textures per MaterialLib and disposes shared highlight maps only once", () => {
    const createTexture = () => new CanvasTexture({ width: 1, height: 1 } as HTMLCanvasElement);
    const lib = new MaterialLib(new Plane(), 1, createTexture);
    const other = new MaterialLib(new Plane(), 1, createTexture);
    lib.setDefinitions(defs); other.setDefinitions(defs);
    const base = lib.get("steel_plain"), hi = lib.highlight("steel_plain"), cap = lib.cap("steel_plain");
    expect(hi.roughnessMap).toBe(base.roughnessMap);
    expect(other.get("steel_plain").roughnessMap).not.toBe(base.roughnessMap);
    const released = [base, hi, cap, base.roughnessMap!].map((resource) => {
      const spy = vi.fn(); resource.addEventListener("dispose", spy); return spy;
    });
    lib.dispose(); lib.dispose();
    for (const spy of released) expect(spy).toHaveBeenCalledTimes(1);
    expect(lib.get("steel_plain")).not.toBe(base);
    lib.dispose(); other.dispose();
  });

  it("invalidates material definitions and configures lazy highlights consistently", () => {
    const lib = new MaterialLib(new Plane(), 1, () => new CanvasTexture({} as HTMLCanvasElement));
    lib.setDefinitions(defs);
    lib.setOptions(true, true);
    const hi = lib.highlight("steel_plain"), released = vi.fn();
    expect(hi.wireframe).toBe(true);
    expect(hi.clippingPlanes).toHaveLength(1);
    hi.addEventListener("dispose", released);
    lib.setDefinitions({ steel_plain: { ...defs.steel_plain, color: "#ff0000", micro: "none" } });
    expect(released).toHaveBeenCalledTimes(1);
    const next = lib.get("steel_plain");
    expect(next.color.getHexString()).toBe("ff0000");
    expect(next.wireframe).toBe(true);
    expect(next.clippingPlanes).toHaveLength(1);
    lib.setOptions(false, false);
    expect(next.clippingPlanes).toHaveLength(0);
    lib.dispose();
  });

  it("disposes shared static scene geometry, materials and texture maps once", () => {
    const root = new Group(), geometry = new BufferGeometry(), texture = new Texture();
    const material = new MeshBasicMaterial({ map: texture, alphaMap: texture });
    root.add(new Mesh(geometry, material), new Mesh(geometry, [material, material]));
    const released = [geometry, material, texture].map((resource) => {
      const spy = vi.fn(); resource.addEventListener("dispose", spy); return spy;
    });
    disposeObjectResources(root);
    for (const spy of released) expect(spy).toHaveBeenCalledTimes(1);
  });
});
