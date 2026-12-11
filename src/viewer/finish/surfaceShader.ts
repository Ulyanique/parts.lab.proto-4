import { ShaderChunk, Vector4, type IUniform, type MeshPhysicalMaterial } from "three";
import { PROCESS_SLOTS, processTable } from "./processLooks";
import type { MaterialDef } from "../../engine/build";

/** Coating + explicit per-triangle processes, adapted from proto-3 796b386. */
export const FINISH_SHADER_KEY = "parts-material-process-v2";
const COMMON = /* glsl */ `
varying vec3 vMicroPos;
varying float vSurf;
varying vec3 vCirc;
varying vec3 vAxis;
uniform vec4 uProcA[${PROCESS_SLOTS}];
uniform vec4 uProcB[${PROCESS_SLOTS}];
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
float sNoise1(float x, float seed) {
  float i = floor(x); float f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(sHash(vec3(i, seed, 0.0)), sHash(vec3(i + 1.0, seed, 0.0)), f);
}
// Рисунок процесса: x — вариация шероховатости, y — высота; обе примерно в −1…1.
vec2 sPattern(int kind, vec3 p, float v, float freq, float feed, float fwP, float fwV) {
  if (kind == 1) {
    float b = 0.0, amp = 0.5, tot = 0.0, f = freq;
    for (int i = 0; i < 4; i++) {
      b += (sNoise1(v * f, float(i) * 7.0) - 0.5) * amp * sFade(f, fwV);
      tot += amp; amp *= 0.62; f *= 4.0;
    }
    b = b / tot * 2.6;
    b *= 0.75 + 0.5 * sNoise(p * 0.35);
    float g = feed > 0.0 ? sin(v / feed * 6.2831853) * sFade(1.0 / feed, fwV) : 0.0;
    return vec2(b, 0.6 * b + 0.4 * g);
  }
  if (kind == 2) {
    vec3 q = vec3(p.xy * freq, p.z * freq * 0.03);
    float a = (sNoise(q) - 0.5) * sFade(freq, fwP) + (sNoise(q * 2.7 + 5.1) - 0.5) * 0.5 * sFade(freq * 2.7, fwP);
    return vec2(a * 1.6, a * 1.6);
  }
  if (kind == 3) {
    float a = (sNoise(p * freq) - 0.5) * sFade(freq, fwP) + (sNoise(p * freq * 3.1 + 9.7) - 0.5) * 0.45 * sFade(freq * 3.1, fwP);
    return vec2(a * 1.5, a * 1.5);
  }
  if (kind == 4) {
    vec3 q = vec3(p.x * freq * 0.04, p.y * freq, p.z * freq);
    float a = (sNoise(q) - 0.5) * sFade(freq, fwP);
    return vec2(a * 1.6, a * 1.6);
  }
  return vec2(0.0);
}
`;
const ROUGHNESS = /* glsl */ `
#include <roughnessmap_fragment>
float sFw = length(fwidth(vMicroPos)) + 1e-6;
int sCode = clamp(int(vSurf + 0.5), 0, ${PROCESS_SLOTS - 1});
vec4 sA = uProcA[sCode], sB = uProcB[sCode];
float sW = 1.0 - clamp(uMicro2.z, 0.0, 1.0);
// Canonical body-Z mapping: circular feed on end faces, axial feed on cylindrical sides.
// Curved meridians use this approximation, not the legacy box-projected UV.
float sEnd = smoothstep(0.7, 0.95, abs(dot(normalize(vNormal), normalize(vAxis))));
float sV = mix(vMicroPos.z, length(vMicroPos.xy), sEnd);
float sFwV = fwidth(sV) + 1e-6;
vec2 sPat = sPattern(int(sA.w + 0.5), vMicroPos, sV, sB.y, sB.w, sFw, sFwV);
float sAniso = sW * sA.y * (1.0 - 0.8 * sEnd);
float sAcross = sA.z;
float sGrain = 0.0;
if (uMicro.x > 0.0) {
  sGrain = (sNoise(vMicroPos * uMicro.x) - 0.5) * 2.0 * sFade(uMicro.x, sFw)
         + (sNoise(vMicroPos * uMicro.x * 2.7 + 17.3) - 0.5) * sFade(uMicro.x * 2.7, sFw);
}
float sMottle = uMicro.w > 0.0 ? (sNoise(vMicroPos * uMicro.w) - 0.5) * sFade(uMicro.w, sFw) : 0.0;
roughnessFactor = clamp(roughnessFactor + sW * (sA.x + sB.x * sPat.x) + uMicro.z * sGrain * 0.5 + uMicro2.x * sMottle, 0.03, 1.0);
diffuseColor.rgb *= 1.0 + uMicro2.y * sMottle * 2.0;
float sHeight = sW * sB.z * sPat.y + uMicro.y * sGrain;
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

const FRAME_TO = /* glsl */ `
{
  vec3 sC = vCirc - normal * dot(normal, vCirc);
  if (dot(sC, sC) < 1e-8) sC = abs(normal.x) < 0.9 ? cross(normal, vec3(1.0, 0.0, 0.0)) : cross(normal, vec3(0.0, 1.0, 0.0));
  sC = normalize(sC);
  vec3 sP = normalize(cross(normal, sC));
  material.anisotropyT = sAcross < 0.5 ? sP : sC;
  material.anisotropyB = sAcross < 0.5 ? sC : sP;
}
`;


function swap(source: string, from: string, to: string): string {
  if (!source.includes(from)) throw new Error(`three.js finish shader: missing ${from}`);
  return source.replace(from, to);
}

export function patchFinishShader(vertex: string, fragment: string): { vertex: string; fragment: string } {
  let v = swap(vertex, "#include <common>", "#include <common>\nattribute float surface;\nvarying vec3 vMicroPos;\nvarying float vSurf;\nvarying vec3 vCirc;\nvarying vec3 vAxis;");
  v = swap(v, "#include <begin_vertex>", "#include <begin_vertex>\nvMicroPos = position;\nvSurf = surface;\nvCirc = (modelViewMatrix * vec4(-position.y, position.x, 0.0, 0.0)).xyz;\nvAxis = (modelViewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz;");
  let f = swap(fragment, "#include <common>", "#include <common>\n" + COMMON);
  f = swap(f, "#include <roughnessmap_fragment>", ROUGHNESS);
  f = swap(f, "#include <normal_fragment_maps>", NORMAL);
  let lights = swap(ShaderChunk.lights_physical_fragment, "vec2 anisotropyV = anisotropyVector;", "vec2 anisotropyV = vec2(sAniso, 0.0);");
  lights = swap(lights, "material.anisotropyT = tbn[ 0 ] * anisotropyV.x + tbn[ 1 ] * anisotropyV.y;", FRAME_TO);
  lights = swap(lights, "material.anisotropyB = tbn[ 1 ] * anisotropyV.x - tbn[ 0 ] * anisotropyV.y;", "");
  lights = swap(lights,
    "material.iridescenceThickness = iridescenceThicknessMaximum;",
    "material.iridescenceThickness = mix(iridescenceThicknessMinimum, iridescenceThicknessMaximum, sFilm);");
  f = swap(f, "#include <lights_physical_fragment>", lights);
  return { vertex: v, fragment: f };
}

const TABLE = processTable();
const vec4s = (rows: number[][]) => rows.map((r) => new Vector4(r[0], r[1], r[2], r[3]));

export function finishUniforms(def: MaterialDef): Record<string, IUniform> {
  const m = typeof def.micro === "object" ? def.micro : undefined;
  return {
    uProcA: { value: vec4s(TABLE.a) },
    uProcB: { value: vec4s(TABLE.b) },
    uMicro: { value: new Vector4(m?.scale ?? 0, m?.bump ?? 0, m?.rough ?? 0, m?.mottle ?? 0) },
    uMicro2: { value: new Vector4(m?.mottleAmp ?? 0, m?.tint ?? 0, def.cover ?? 0, 0) },
  };
}

/** Attach to base AND highlight clones: Three.clone() does not copy onBeforeCompile. */
export function applyFinishShader(material: MeshPhysicalMaterial, def: MaterialDef): void {
  // Keep legacy texture maps too; code 0 is neutral on unannotated geometry.
  material.anisotropy = 1; // compile Three branch; actual strength is per-face in GLSL
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, finishUniforms(def));
    const out = patchFinishShader(shader.vertexShader, shader.fragmentShader);
    shader.vertexShader = out.vertex;
    shader.fragmentShader = out.fragment;
  };
  material.customProgramCacheKey = () => FINISH_SHADER_KEY;
}
