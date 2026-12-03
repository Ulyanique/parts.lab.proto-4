import { CanvasTexture, Color, MeshPhysicalMaterial, RepeatWrapping, ShaderMaterial, BackSide, Plane, LinearMipmapLinearFilter } from "three";
import type { MaterialDef } from "../engine/build";

/** Процедурные карты микрорельефа (шероховатость): мелкое зерно и следы обработки */
let texFine: CanvasTexture | null = null;
let texTurned: CanvasTexture | null = null;

function makeNoise(kind: "fine" | "turned"): CanvasTexture {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(S, S);
  let seed = kind === "fine" ? 12345 : 777;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  // тайлящийся value-noise с плавной интерполяцией (две октавы)
  const lattice = (n: number) => Float32Array.from({ length: n * n }, () => rnd());
  const L1 = lattice(8),
    L2 = lattice(32);
  const sm = (t: number) => t * t * (3 - 2 * t);
  const vnoise = (L: Float32Array, n: number, x: number, y: number) => {
    const fx = (x / S) * n,
      fy = (y / S) * n;
    const x0 = Math.floor(fx),
      y0 = Math.floor(fy);
    const tx = sm(fx - x0),
      ty = sm(fy - y0);
    const g = (i: number, j: number) => L[(((j % n) + n) % n) * n + (((i % n) + n) % n)];
    return (g(x0, y0) * (1 - tx) + g(x0 + 1, y0) * tx) * (1 - ty) + (g(x0, y0 + 1) * (1 - tx) + g(x0 + 1, y0 + 1) * tx) * ty;
  };
  const lines = new Float32Array(S);
  for (let i = 0; i < S; i++) lines[i] = rnd();
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const low = 0.6 * vnoise(L1, 8, x, y) + 0.4 * vnoise(L2, 32, x, y);
      let v = 0.8 + 0.1 * low + 0.07 * rnd();
      if (kind === "turned") v = 0.76 + 0.07 * low + 0.1 * lines[y] + 0.05 * rnd();
      const g = Math.max(0, Math.min(255, Math.round(v * 255)));
      const o = (y * S + x) * 4;
      img.data[o] = g;
      img.data[o + 1] = g;
      img.data[o + 2] = g;
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  t.minFilter = LinearMipmapLinearFilter;
  return t;
}

export function makeMaterial(id: string, def: MaterialDef): MeshPhysicalMaterial {
  const m = new MeshPhysicalMaterial({
    color: new Color(def.color),
    metalness: def.metalness,
    roughness: Math.min(1, def.roughness * 1.12),
    clearcoat: def.clearcoat ?? 0,
    clearcoatRoughness: def.clearcoatRoughness ?? 0.2,
    sheen: def.sheen ?? 0,
    sheenRoughness: 0.55,
    sheenColor: new Color(def.color).lerp(new Color("#ffffff"), 0.4),
    envMapIntensity: 1,
  });
  if (def.micro === "fine") m.roughnessMap = texFine ?? (texFine = makeNoise("fine"));
  else if (def.micro === "turned") m.roughnessMap = texTurned ?? (texTurned = makeNoise("turned"));
  m.userData.id = id;
  return m;
}

/** Материал сечения: штриховка под 45° (ГОСТ 2.306 — металлы), как на чертеже */
export function makeCapMaterial(color: string, planes: Plane[], pixelRatio: number): ShaderMaterial {
  const base = new Color(color).multiplyScalar(0.5);
  const line = new Color(color).lerp(new Color("#ffffff"), 0.15);
  return new ShaderMaterial({
    side: BackSide,
    clipping: true,
    clippingPlanes: planes,
    uniforms: { uBase: { value: base }, uLine: { value: line }, uStep: { value: 7 * pixelRatio }, uW: { value: 1.3 * pixelRatio } },
    vertexShader: /* glsl */ `
      #include <common>
      #include <clipping_planes_pars_vertex>
      void main() {
        #include <begin_vertex>
        #include <project_vertex>
        #include <clipping_planes_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <clipping_planes_pars_fragment>
      uniform vec3 uBase; uniform vec3 uLine; uniform float uStep; uniform float uW;
      void main() {
        #include <clipping_planes_fragment>
        float h = mod(gl_FragCoord.x + gl_FragCoord.y, uStep);
        float k = 1.0 - smoothstep(uW - 0.6, uW + 0.6, h);
        gl_FragColor = vec4(mix(uBase, uLine, k), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}
