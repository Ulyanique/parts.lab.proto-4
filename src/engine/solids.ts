import { ShapeUtils, Vector2 } from "three";
import type { BooleanKernel, BooleanMode } from "./boolean/types";
import { MeshBuilder, MeshData, orient } from "./mesh";
import { cleanLoop, polygonArea, V2 } from "./path2d";

/** Тело вращения: замкнутый профиль (r, z) вокруг оси Z */
export function revolve(profileIn: V2[], seg: number): MeshData {
  const prof = cleanLoop(
    profileIn.map(([r, z]) => [Math.max(0, r), z] as V2),
    true,
    1e-9,
  );
  const n = prof.length;
  const b = new MeshBuilder();
  const ring: number[][] = prof.map(([r, z]) => {
    if (r < 1e-7) return [b.v(0, 0, z)];
    const a: number[] = [];
    for (let k = 0; k < seg; k++) {
      const th = (2 * Math.PI * k) / seg;
      a.push(b.v(r * Math.cos(th), r * Math.sin(th), z));
    }
    return a;
  });
  for (let i = 0; i < n; i++) {
    const A = ring[i],
      B = ring[(i + 1) % n];
    for (let k = 0; k < seg; k++) {
      const k2 = (k + 1) % seg;
      const a0 = A.length === 1 ? A[0] : A[k];
      const a1 = A.length === 1 ? A[0] : A[k2];
      const b0 = B.length === 1 ? B[0] : B[k];
      const b1 = B.length === 1 ? B[0] : B[k2];
      b.t(a0, b0, b1);
      b.t(a0, b1, a1);
    }
  }
  return orient(b.done());
}

/** Тело по сечениям: [{z, loops}] — одинаковая топология контуров в каждом сечении */
export function loft(secs: { z: number; loops: V2[][] }[]): MeshData {
  const S: V2[][][] = secs.map((sec) =>
    sec.loops.map((l, i) => {
      let p = cleanLoop(l, true, 1e-9);
      const a = polygonArea(p);
      if ((i === 0 && a < 0) || (i > 0 && a > 0)) p = p.slice().reverse();
      return p;
    }),
  );
  for (let i = 1; i < S.length; i++) {
    if (S[i].length !== S[0].length || S[i].some((l, k) => l.length !== S[0][k].length))
      throw new Error("loft: сечения имеют разную топологию контуров");
  }
  const b = new MeshBuilder();
  const rings: number[][][] = S.map((loops, si) => loops.map((l) => l.map(([x, y]) => b.v(x, y, secs[si].z))));
  for (let s = 0; s < S.length - 1; s++) {
    for (let li = 0; li < S[0].length; li++) {
      const n = S[0][li].length;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const A = rings[s][li][i],
          B = rings[s][li][j],
          C = rings[s + 1][li][j],
          D = rings[s + 1][li][i];
        b.t(A, B, C);
        b.t(A, C, D);
      }
    }
  }
  const cap = (si: number, up: boolean) => {
    const loops = S[si];
    const contour = loops[0].map(([x, y]) => new Vector2(x, y));
    const holes = loops.slice(1).map((l) => l.map(([x, y]) => new Vector2(x, y)));
    const flat: V2[] = [...loops[0], ...loops.slice(1).flat()];
    const ids = rings[si].flat();
    for (const [a, c, d] of ShapeUtils.triangulateShape(contour, holes)) {
      const area = (flat[c][0] - flat[a][0]) * (flat[d][1] - flat[a][1]) - (flat[d][0] - flat[a][0]) * (flat[c][1] - flat[a][1]);
      const ccw = area >= 0;
      if (ccw === up) b.t(ids[a], ids[c], ids[d]);
      else b.t(ids[a], ids[d], ids[c]);
    }
  };
  cap(S.length - 1, true);
  cap(0, false);
  return orient(b.done());
}

/** Призма / винтовая призма (twist, град на всю высоту) по контурам [внешний, ...отверстия] */
export function extrude(loops: V2[][], z0: number, z1: number, twistDeg = 0): MeshData {
  const slices = twistDeg === 0 ? 1 : Math.min(90, Math.max(2, Math.ceil(Math.abs(twistDeg) / 2.5)));
  const secs: { z: number; loops: V2[][] }[] = [];
  for (let s = 0; s <= slices; s++) {
    const t = s / slices;
    const ang = (twistDeg * t * Math.PI) / 180;
    const c = Math.cos(ang),
      sn = Math.sin(ang);
    secs.push({ z: z0 + (z1 - z0) * t, loops: loops.map((l) => l.map(([x, y]) => [x * c - y * sn, x * sn + y * c] as V2)) });
  }
  return loft(secs);
}

/* ------------------------------ CSG ------------------------------ */

/** No silent fallback: failed subtraction must never look like a valid uncut body. */
export function csg(op: BooleanMode, a: MeshData, b: MeshData, kernel?: BooleanKernel): MeshData {
  if (!kernel) throw new Error("CSG: BooleanKernel is required; initialize createManifoldKernel()");
  return kernel[op](a, [b]);
}
