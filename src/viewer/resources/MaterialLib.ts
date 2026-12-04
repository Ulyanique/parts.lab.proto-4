import { Color, type Material, type MeshPhysicalMaterial, type Plane, type Texture } from "three";
import type { MaterialDef } from "../../engine/build";
import { applyFinishShader } from "../finish/surfaceShader";
import { makeCapMaterial, makeMaterial, makeNoiseTexture } from "../materials";

/** Per-viewer material/texture owner, following proto-3's MaterialLib lifetime. */
export class MaterialLib {
  private base = new Map<string, MeshPhysicalMaterial>();
  private highlights = new Map<string, MeshPhysicalMaterial>();
  private caps = new Map<string, Material>();
  private textures = new Map<"fine" | "turned", Texture>();
  private defs: Record<string, MaterialDef> = {};
  private wire = false;
  private section = false;

  constructor(
    private readonly plane: Plane,
    private readonly pixelRatio: number,
    private readonly textureFactory: typeof makeNoiseTexture = makeNoiseTexture,
  ) {}

  setDefinitions(defs: Record<string, MaterialDef>): void {
    if (defs === this.defs) return;
    this.dispose();
    this.defs = defs;
  }

  get(id: string): MeshPhysicalMaterial {
    let material = this.base.get(id);
    if (!material) {
      const def = this.definition(id);
      let texture: Texture | undefined;
      if (def.micro === "fine" || def.micro === "turned") {
        texture = this.textures.get(def.micro);
        if (!texture) { texture = this.textureFactory(def.micro); this.textures.set(def.micro, texture); }
      }
      material = makeMaterial(id, def, texture);
      this.configure(material);
      this.base.set(id, material);
    }
    return material;
  }

  highlight(id: string): MeshPhysicalMaterial {
    let material = this.highlights.get(id);
    if (!material) {
      material = this.get(id).clone();
      applyFinishShader(material, this.definition(id));
      material.emissive = new Color("#3d6bff");
      material.emissiveIntensity = 0.28;
      this.highlights.set(id, material);
    }
    return material;
  }

  cap(id: string): Material {
    let material = this.caps.get(id);
    if (!material) {
      material = makeCapMaterial(this.definition(id).color, [this.plane], this.pixelRatio);
      this.caps.set(id, material);
    }
    return material;
  }

  setOptions(wire: boolean, section: boolean): void {
    this.wire = wire;
    this.section = section;
    for (const material of [...this.base.values(), ...this.highlights.values()]) this.configure(material);
  }

  dispose(): void {
    // Clones borrow maps: only this library owns/disposes the shared textures.
    for (const material of [...this.base.values(), ...this.highlights.values(), ...this.caps.values()]) material.dispose();
    for (const texture of this.textures.values()) texture.dispose();
    this.base.clear();
    this.highlights.clear();
    this.caps.clear();
    this.textures.clear();
  }

  private definition(id: string): MaterialDef {
    const def = this.defs[id] ?? this.defs.steel_plain;
    if (!def) throw new Error(`[MaterialLib] no material definition: ${id}`);
    return def;
  }

  private configure(material: MeshPhysicalMaterial): void {
    const sectionChanged = Boolean(material.clippingPlanes?.length) !== this.section;
    material.wireframe = this.wire;
    material.clippingPlanes = this.section ? [this.plane] : [];
    material.clipShadows = true;
    if (sectionChanged) material.needsUpdate = true;
  }
}
