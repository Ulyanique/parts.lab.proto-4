import { BufferGeometry, Color, Float32BufferAttribute, Group, Matrix3, Mesh, MeshPhysicalMaterial, Scene, Vector3 } from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import type { BuildResult, Catalog, PartDef } from "../engine/build";
import { renderDataOf } from "../viewer/render";
import { sanitizeFilename } from "../utils/format";

/** Треугольники в мировых координатах (сборка в собранном виде), мм, Z вверх */
interface Item {
  name: string;
  material: string;
  pos: Float32Array;
  nor: Float32Array;
}

function collect(res: BuildResult): Item[] {
  const out: Item[] = [];
  const nm = new Matrix3();
  const v = new Vector3();
  for (const ins of res.instances) {
    nm.getNormalMatrix(ins.matrix);
    for (const b of ins.part.bodies) {
      const rd = renderDataOf(b.mesh);
      const pos = new Float32Array(rd.position.length);
      const nor = new Float32Array(rd.normal.length);
      for (let i = 0; i < pos.length; i += 3) {
        v.set(rd.position[i], rd.position[i + 1], rd.position[i + 2]).applyMatrix4(ins.matrix);
        pos[i] = v.x;
        pos[i + 1] = v.y;
        pos[i + 2] = v.z;
        v.set(rd.normal[i], rd.normal[i + 1], rd.normal[i + 2]).applyMatrix3(nm).normalize();
        nor[i] = v.x;
        nor[i + 1] = v.y;
        nor[i + 2] = v.z;
      }
      const idx = ins.key.includes("#") ? "_" + ins.key.split("#")[1] : "";
      out.push({ name: `${ins.name}${idx} - ${b.name}`, material: b.material, pos, nor });
    }
  }
  return out;
}

export function fileBase(res: BuildResult): string {
  return sanitizeFilename(res.resolved.designation);
}

export function toSTL(res: BuildResult): Blob {
  const items = collect(res);
  let n = 0;
  for (const it of items) n += it.pos.length / 9;
  const buf = new ArrayBuffer(84 + n * 50);
  const dv = new DataView(buf);
  const header = `PartGen ${res.id} mm`;
  for (let i = 0; i < Math.min(80, header.length); i++) dv.setUint8(i, header.charCodeAt(i) & 0x7f);
  dv.setUint32(80, n, true);
  let o = 84;
  for (const it of items) {
    const p = it.pos;
    for (let t = 0; t < p.length; t += 9) {
      const ux = p[t + 3] - p[t],
        uy = p[t + 4] - p[t + 1],
        uz = p[t + 5] - p[t + 2];
      const vx = p[t + 6] - p[t],
        vy = p[t + 7] - p[t + 1],
        vz = p[t + 8] - p[t + 2];
      let nx = uy * vz - uz * vy,
        ny = uz * vx - ux * vz,
        nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l;
      ny /= l;
      nz /= l;
      dv.setFloat32(o, nx, true);
      dv.setFloat32(o + 4, ny, true);
      dv.setFloat32(o + 8, nz, true);
      for (let k = 0; k < 9; k++) dv.setFloat32(o + 12 + k * 4, p[t + k], true);
      dv.setUint16(o + 48, 0, true);
      o += 50;
    }
  }
  return new Blob([buf], { type: "model/stl" });
}

/* ------------------------------ ZIP (store) ------------------------------ */

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(d: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zip(files: { name: string; data: Uint8Array }[]): Blob {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const f of files) {
    const name = enc.encode(f.name);
    const crc = crc32(f.data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true);
    lh.setUint16(6, 0x0800, true);
    lh.setUint16(8, 0, true);
    lh.setUint16(10, dosTime, true);
    lh.setUint16(12, dosDate, true);
    lh.setUint32(14, crc, true);
    lh.setUint32(18, f.data.length, true);
    lh.setUint32(22, f.data.length, true);
    lh.setUint16(26, name.length, true);
    lh.setUint16(28, 0, true);
    parts.push(new Uint8Array(lh.buffer), name, f.data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(4, 20, true);
    ch.setUint16(6, 20, true);
    ch.setUint16(8, 0x0800, true);
    ch.setUint16(10, 0, true);
    ch.setUint16(12, dosTime, true);
    ch.setUint16(14, dosDate, true);
    ch.setUint32(16, crc, true);
    ch.setUint32(20, f.data.length, true);
    ch.setUint32(24, f.data.length, true);
    ch.setUint16(28, name.length, true);
    ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), name);
    offset += 30 + name.length + f.data.length;
  }
  const cdSize = central.reduce((s, a) => s + a.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)] as BlobPart[], { type: "application/zip" });
}

export function toOBJZip(res: BuildResult, cat: Catalog): Blob {
  const items = collect(res);
  const base = fileBase(res);
  const vmap = new Map<string, number>();
  const nmap = new Map<string, number>();
  const V: string[] = [];
  const N: string[] = [];
  const lines: string[] = [`# PartGen — ${res.resolved.designation}`, "# units: mm, Z up", `mtllib ${base}.mtl`];
  const used = new Set<string>();
  for (const it of items) {
    lines.push(`o ${it.name.replace(/\s+/g, "_")}`, `usemtl ${it.material}`);
    used.add(it.material);
    const p = it.pos,
      n = it.nor;
    for (let t = 0; t < p.length; t += 9) {
      const f: string[] = [];
      for (let k = 0; k < 3; k++) {
        const o = t + k * 3;
        const vk = `${p[o].toFixed(4)} ${p[o + 1].toFixed(4)} ${p[o + 2].toFixed(4)}`;
        let vi = vmap.get(vk);
        if (vi === undefined) {
          vi = V.length + 1;
          vmap.set(vk, vi);
          V.push(vk);
        }
        const nk = `${n[o].toFixed(3)} ${n[o + 1].toFixed(3)} ${n[o + 2].toFixed(3)}`;
        let ni = nmap.get(nk);
        if (ni === undefined) {
          ni = N.length + 1;
          nmap.set(nk, ni);
          N.push(nk);
        }
        f.push(`${vi}//${ni}`);
      }
      lines.push(`f ${f.join(" ")}`);
    }
  }
  const body = [...lines.slice(0, 3), ...V.map((s) => "v " + s), ...N.map((s) => "vn " + s), ...lines.slice(3)].join("\n");
  const mtl = [...used]
    .map((id) => {
      const m = cat.materials[id];
      const c = new Color(m.color);
      const ks = m.metalness > 0.5 ? 0.9 : 0.35;
      return `newmtl ${id}\nKd ${c.r.toFixed(4)} ${c.g.toFixed(4)} ${c.b.toFixed(4)}\nKs ${ks} ${ks} ${ks}\nNs ${Math.round(Math.pow(1 - m.roughness, 2) * 900 + 10)}\nd 1\nillum 2\n# ${m.name}`;
    })
    .join("\n\n");
  const enc = new TextEncoder();
  return zip([
    { name: `${base}.obj`, data: enc.encode(body) },
    { name: `${base}.mtl`, data: enc.encode(mtl) },
  ]);
}

export async function toGLB(res: BuildResult, cat: Catalog): Promise<Blob> {
  const items = collect(res);
  const root = new Group();
  root.name = res.resolved.designation;
  root.rotation.x = -Math.PI / 2; // Z-up (CAD) → Y-up (glTF)
  root.scale.setScalar(0.001); // мм → м
  const matCache = new Map<string, MeshPhysicalMaterial>();
  for (const it of items) {
    let g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(it.pos, 3));
    g.setAttribute("normal", new Float32BufferAttribute(it.nor, 3));
    g = mergeVertices(g, 1e-4);
    let m = matCache.get(it.material);
    if (!m) {
      const d = cat.materials[it.material];
      m = new MeshPhysicalMaterial({
        name: d.name,
        color: new Color(d.color),
        metalness: d.metalness,
        roughness: d.roughness,
        clearcoat: d.clearcoat ?? 0,
        clearcoatRoughness: d.clearcoatRoughness ?? 0,
      });
      matCache.set(it.material, m);
    }
    const mesh = new Mesh(g, m);
    mesh.name = it.name;
    root.add(mesh);
  }
  const scene = new Scene();
  scene.add(root);
  const buf = (await new GLTFExporter().parseAsync(scene, { binary: true })) as ArrayBuffer;
  return new Blob([buf], { type: "model/gltf-binary" });
}

export function toJSON(res: BuildResult, def: PartDef, cat: Catalog): Blob {
  const bb = res.bbox;
  const data = {
    generator: "PartGen",
    id: def.id,
    kind: def.kind,
    designation: res.resolved.designation,
    standards: def.designations, // Legacy field retained for existing consumers.
    passport: def.standards ? { id: def.id, standards: def.standards, checked: def.checked, notes: def.notes } : undefined,
    parameters: res.resolved.values,
    materials: Object.fromEntries(Object.entries(res.resolved.slotVals).map(([k, v]) => [k, { id: v, name: cat.materials[v]?.name, density_kg_m3: cat.materials[v]?.density }])),
    dimensions: res.resolved.show,
    mass_g: +res.mass.toFixed(4),
    volume_mm3: +res.volume.toFixed(3),
    bbox_mm: bb ? { min: bb.min.map((x) => +x.toFixed(4)), max: bb.max.map((x) => +x.toFixed(4)), size: bb.max.map((x, i) => +(x - bb.min[i]).toFixed(4)) } : null,
    components: res.instances.map((i) => ({ name: i.name, part: i.partId, mass_g: +i.part.mass.toFixed(4), bodies: i.part.bodies.map((b) => ({ name: b.name, material: b.material, volume_mm3: +b.volume.toFixed(3), mass_g: +b.mass.toFixed(4) })) })),
    definition: def,
  };
  return new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
}

export function download(blob: Blob, filename: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
