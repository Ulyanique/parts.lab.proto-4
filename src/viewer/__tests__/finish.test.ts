import { describe, expect, it, vi } from "vitest";
import { Color, Mesh, Plane, ShaderLib, ShaderMaterial, Vector3, Vector4, type MeshPhysicalMaterial } from "three";
import type { MaterialDef } from "../../engine/build";
import { catalog } from "../../catalog";
import { makeMaterial } from "../materials";
import { physicalMaterial } from "../finish/physicalMaterial";
import { applyFinishShader, FINISH_SHADER_KEY, finishUniforms, patchFinishShader } from "../finish/surfaceShader";
import { MaterialLib } from "../resources/MaterialLib";
import { PROCESS_LOOKS, PROCESS_SLOTS, processTable } from "../finish/processLooks";
import { buildStudio, STUDIO_DOME } from "../studio";
import { disposeObjectResources } from "../resources/dispose";

const materials = catalog.materials;
const zinc: MaterialDef = materials.zinc_yellow;
const shader = () => ({ vertexShader: ShaderLib.physical.vertexShader, fragmentShader: ShaderLib.physical.fragmentShader, uniforms: {} });
function compile(material: MeshPhysicalMaterial) {
  const s = shader();
  material.onBeforeCompile(s as Parameters<MeshPhysicalMaterial["onBeforeCompile"]>[0], null!);
  return s;
}

describe("portable coating layer", () => {
  it("patches current Three physical chunks, including spatial film thickness", () => {
    const s = patchFinishShader(shader().vertexShader, shader().fragmentShader);
    expect(s.vertex).toContain("vMicroPos = position;");
    expect(s.fragment).toContain("fwidth(vMicroPos)");
    expect(s.fragment).toContain("mix(iridescenceThicknessMinimum, iridescenceThicknessMaximum, sFilm)");
    expect(s.fragment).toContain("dot(sPerturbed, sPerturbed) > 1e-20");
    expect(s.fragment).not.toContain("#include <lights_physical_fragment>");
    expect(s.fragment).not.toContain("attribute");
  });

  it("fails explicitly when Three shader anchors change", () => {
    expect(() => patchFinishShader("void main(){}", shader().fragmentShader)).toThrow(/missing/);
    expect(() => patchFinishShader(shader().vertexShader, "#include <common>")).toThrow(/missing/);
  });

  it("keeps material variation in isolated uniforms, not program variants", () => {
    const a = makeMaterial("yellow", zinc), b = makeMaterial("clear", materials.zinc_clear);
    expect(a.customProgramCacheKey()).toBe(FINISH_SHADER_KEY);
    expect(b.customProgramCacheKey()).toBe(a.customProgramCacheKey());
    const first = finishUniforms(zinc), second = finishUniforms(zinc);
    expect(first.uMicro.value).toBeInstanceOf(Vector4);
    expect(first.uMicro.value).not.toBe(second.uMicro.value);
    expect(first.uMicro.value.toArray()).toEqual([22, 0.004, 0.08, 2.42]);
    expect(compile(a).fragmentShader).toContain("sHeight");
    a.dispose(); b.dispose();
  });

  it("retains procedural shading on highlights with no canvas or texture allocations", () => {
    const texture = vi.fn(() => { throw new Error("unexpected texture allocation"); });
    const lib = new MaterialLib(new Plane(), 1, texture);
    lib.setDefinitions({ steel_plain: zinc });
    lib.setOptions(false, true);
    const base = lib.get("steel_plain"), hi = lib.highlight("steel_plain");
    expect(texture).not.toHaveBeenCalled();
    expect(base.roughnessMap).toBeNull();
    expect(compile(hi)).toEqual(compile(base));
    expect(hi.customProgramCacheKey()).toBe(base.customProgramCacheKey());
    expect(hi.clippingPlanes).toHaveLength(1);
    const released = [base, hi].map((m) => { const f = vi.fn(); m.addEventListener("dispose", f); return f; });
    lib.dispose(); lib.dispose();
    released.forEach((f) => expect(f).toHaveBeenCalledTimes(1));
  });

  it.each(["fine", "turned", "none", undefined] as const)("supports process shader with legacy %s", (micro) => {
    const material = physicalMaterial({ ...zinc, micro });
    applyFinishShader(material, { ...zinc, micro });
    expect(material.customProgramCacheKey()).toBe(FINISH_SHADER_KEY);
    expect(finishUniforms({ ...zinc, micro }).uMicro.value.toArray()).toEqual([0, 0, 0, 0]);
    expect(compile(material).vertexShader).toContain("vSurf = surface;");
    material.dispose();
  });

  it.each(Object.entries(materials))("shares portable PBR between viewer/GLB: %s", (id, def) => {
    const view = makeMaterial(id, def), portable = physicalMaterial(def);
    expect(view.roughness).toBe(def.roughness); // no former 1.12 multiplier
    expect(view.color).toEqual(new Color(def.color));
    for (const key of ["color", "metalness", "roughness", "clearcoat", "clearcoatRoughness", "iridescence", "iridescenceIOR", "iridescenceThicknessMinimum", "iridescenceThicknessMaximum", "sheen", "sheenColor"] as const) {
      expect(view[key]).toEqual(portable[key]);
    }
    expect(portable.onBeforeCompile).toBe(Object.getPrototypeOf(portable).onBeforeCompile);
    view.dispose(); portable.dispose();
  });

  it("retains yellow chromate film and safe defaults", () => {
    const m = physicalMaterial(zinc);
    expect(m.iridescence).toBe(0.5);
    expect(m.iridescenceIOR).toBe(1.5);
    expect([m.iridescenceThicknessMinimum, m.iridescenceThicknessMaximum]).toEqual([300, 420]);
    const defaults = physicalMaterial({ ...zinc, iridescenceThickness: [] });
    expect([defaults.iridescenceThicknessMinimum, defaults.iridescenceThicknessMaximum]).toEqual([100, 400]);
    m.dispose(); defaults.dispose();
  });
});

describe("explicit process shading", () => {
  it("uses stable face attributes and a UV-independent anisotropy frame", () => {
    const out = patchFinishShader(shader().vertexShader, shader().fragmentShader);
    expect(out.vertex).toContain("attribute float surface;");
    expect(out.vertex).toContain("vSurf = surface;");
    expect(out.fragment).toContain("vec2 anisotropyV = vec2(sAniso, 0.0)");
    expect(out.fragment).toContain("dot(sC, sC) < 1e-8");
    expect(out.fragment).not.toContain("tbn[ 0 ] * anisotropyV.x");
    expect(out.fragment).not.toContain("vUv.y"); // legacy UV is box-projected here
    expect(out.fragment).toContain("1.0 - 0.8 * sEnd");
  });

  it("keeps code zero neutral and all twelve look slots finite", () => {
    const table = processTable();
    expect(table.a).toHaveLength(PROCESS_SLOTS);
    expect(table.b).toHaveLength(PROCESS_SLOTS);
    expect(table.a[0]).toEqual([0, 0, 0, 0]);
    expect(table.b[0]).toEqual([0, 1, 0, 0]);
    for (const row of [...table.a, ...table.b]) expect(row.every(Number.isFinite)).toBe(true);
    for (const look of Object.values(PROCESS_LOOKS)) {
      if (look.across === "circumference") expect(look.aniso).toBeLessThanOrEqual(0.12);
    }
  });

  it("attenuates processes without changing the independent coating layer", () => {
    const bare = finishUniforms({ ...zinc, cover: 0 }), hidden = finishUniforms({ ...zinc, cover: 1 });
    expect(bare.uMicro.value).toEqual(hidden.uMicro.value);
    expect(bare.uMicro2.value.z).toBe(0);
    expect(hidden.uMicro2.value.z).toBe(1);
    expect(bare.uProcA.value).not.toBe(hidden.uProcA.value);
    expect(bare.uProcA.value).toEqual(hidden.uProcA.value);
    const view = makeMaterial("test", zinc), portable = physicalMaterial(zinc);
    expect(view.anisotropy).toBe(1); // shader branch enable, not actual per-face strength
    expect(portable.anisotropy).toBe(0); // must never export fake global anisotropy=1
    view.dispose(); portable.dispose();
  });
});

describe("soft Z-up reflection studio", () => {
  it("has a non-black dome and bounded individual panel/horizon contrast", () => {
    const scene = buildStudio();
    expect(Math.min(...STUDIO_DOME.floor)).toBeGreaterThan(0.1);
    const panels = scene.children.slice(1) as Mesh[];
    expect(panels).toHaveLength(11);
    for (const panel of panels) {
      expect(panel.userData.studioPower / Math.min(...STUDIO_DOME.horizon)).toBeLessThanOrEqual(20);
      expect((panel.material as ShaderMaterial).fragmentShader).toContain("smoothstep(0.0, 0.18");
      const forward = new Vector3(0, 0, 1).applyQuaternion(panel.quaternion);
      expect(forward.dot(panel.position.clone().normalize())).toBeCloseTo(-1);
    }
    expect(panels[0].position.z).toBe(32);
    expect(panels.slice(-6).every((p) => p.position.z === -4)).toBe(true);
    expect((scene.children[0] as Mesh).material).toHaveProperty("fragmentShader", expect.stringContaining("normalize(vP).z"));
    const released = scene.children.flatMap((o) => {
      const m = o as Mesh;
      return [m.geometry, m.material as ShaderMaterial].map((resource) => {
        const f = vi.fn(); resource.addEventListener("dispose", f); return f;
      });
    });
    disposeObjectResources(scene);
    released.forEach((f) => expect(f).toHaveBeenCalledTimes(1));
  });
});
