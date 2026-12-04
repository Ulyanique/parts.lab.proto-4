import { ShaderChunk, Vector4, type IUniform, type MeshPhysicalMaterial } from "three";
import type { MaterialDef } from "../../engine/build";

/** Material/coating layer adapted from proto-3 76e188d; no invented per-face process tags. */
export const FINISH_SHADER_KEY = "parts-material-finish-v1";
const COMMON = /* glsl */ `
varying vec3 vMicroPos;
uniform vec4 uMicro;
uniform vec4 uMicro2;
float sHash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float sNoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sHash(i), sHash(i + vec3(1, 0, 0)), f.x), mix(sHash(i + vec3(0, 1, 0)), sHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(sHash(i + vec3(0, 0, 1)), sHash(i + vec3(1, 0, 1)), f.x), mix(sHash(i + vec3(0, 1, 1)), sHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
// Suppress periods smaller than ~3 pixels rather than rendering grain as moire.
float sFade(float f, float fw) { return 1.0 - smoothstep(0.15, 0.4, f * fw); }
`;
const ROUGHNESS = /* glsl */ `
#include <roughnessmap_fragment>
float sFw = length(fwidth(vMicroPos)) + 1e-6;
float sGrain = 0.0;
if (uMicro.x > 0.0) {
  sGrain = (sNoise(vMicroPos * uMicro.x) - 0.5) * 2.0 * sFade(uMicro.x, sFw)
         + (sNoise(vMicroPos * uMicro.x * 2.7 + 17.3) - 0.5) * sFade(uMicro.x * 2.7, sFw);
}
float sMottle = uMicro.w > 0.0 ? (sNoise(vMicroPos * uMicro.w) - 0.5) * sFade(uMicro.w, sFw) : 0.0;
roughnessFactor = clamp(roughnessFactor + uMicro.z * sGrain * 0.5 + uMicro2.x * sMottle, 0.03, 1.0);
diffuseColor.rgb *= 1.0 + uMicro2.y * sMottle * 2.0;
float sHeight = uMicro.y * sGrain;
float sFilm = clamp(0.5 + (sNoise(vMicroPos * 0.12 + 4.1) - 0.5) * 1.6 + (sNoise(vMicroPos * 0.5 + 11.7) - 0.5) * 0.4, 0.0, 1.0);
`;
const NORMAL = /* glsl */ `
#include <normal_fragment_maps>
{
  vec3 sSx = dFdx(-vViewPosition), sSy = dFdy(-vViewPosition);
  vec3 sR1 = cross(sSy, normal), sR2 = cross(normal, sSx);
  float sDet = dot(sSx, sR1) * faceDirection;
  vec3 sGrad = sign(sDet) * (dFdx(sHeight) * sR1 + dFdy(sHeight) * sR2);
  vec3 sPerturbed = abs(sDet) * normal - sGrad;
  // Degenerate screen-space derivatives must not normalize a zero vector.
  if (dot(sPerturbed, sPerturbed) > 1e-20) normal = normalize(sPerturbed);
}
`;

function swap(source: string, from: string, to: string): string {
  if (!source.includes(from)) throw new Error(`three.js finish shader: missing ${from}`);
  return source.replace(from, to);
}

export function patchFinishShader(vertex: string, fragment: string): { vertex: string; fragment: string } {
  let v = swap(vertex, "#include <common>", "#include <common>\nvarying vec3 vMicroPos;");
  v = swap(v, "#include <begin_vertex>", "#include <begin_vertex>\nvMicroPos = position;");
  let f = swap(fragment, "#include <common>", "#include <common>\n" + COMMON);
  f = swap(f, "#include <roughnessmap_fragment>", ROUGHNESS);
  f = swap(f, "#include <normal_fragment_maps>", NORMAL);
  const lights = swap(ShaderChunk.lights_physical_fragment,
    "material.iridescenceThickness = iridescenceThicknessMaximum;",
    "material.iridescenceThickness = mix(iridescenceThicknessMinimum, iridescenceThicknessMaximum, sFilm);");
  f = swap(f, "#include <lights_physical_fragment>", lights);
  return { vertex: v, fragment: f };
}

export function finishUniforms(def: MaterialDef): Record<string, IUniform> {
  const m = typeof def.micro === "object" ? def.micro : undefined;
  return {
    uMicro: { value: new Vector4(m?.scale ?? 0, m?.bump ?? 0, m?.rough ?? 0, m?.mottle ?? 0) },
    uMicro2: { value: new Vector4(m?.mottleAmp ?? 0, m?.tint ?? 0, 0, 0) },
  };
}

/** Attach to base AND highlight clones: Three.clone() does not copy onBeforeCompile. */
export function applyFinishShader(material: MeshPhysicalMaterial, def: MaterialDef): void {
  if (typeof def.micro !== "object") return; // Legacy procedural textures remain supported.
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, finishUniforms(def));
    const out = patchFinishShader(shader.vertexShader, shader.fragmentShader);
    shader.vertexShader = out.vertex;
    shader.fragmentShader = out.fragment;
  };
  material.customProgramCacheKey = () => FINISH_SHADER_KEY;
}
