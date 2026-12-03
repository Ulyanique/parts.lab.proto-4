import { Vector3 } from "three";
import type { BuildResult } from "../engine/build";

export type ProjectionView = "front" | "top" | "right";

function project2D(v: Vector3, view: ProjectionView): [number, number] {
  if (view === "top") return [v.x, -v.y];
  if (view === "right") return [v.y, -v.z];
  return [v.x, -v.z]; // front
}

/**
 * Генерирует векторную 2D-проекцию модели в формате SVG (в миллиметрах)
 * для вставки в документацию, схемы и презентации.
 */
export function toProjectionSVG(res: BuildResult, view: ProjectionView = "front"): Blob {
  const v0 = new Vector3();
  const v1 = new Vector3();
  const v2 = new Vector3();

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const paths: string[] = [];

  for (const ins of res.instances) {
    for (const b of ins.part.bodies) {
      const { pos, idx } = b.mesh;
      const dParts: string[] = [];
      for (let i = 0; i < idx.length; i += 3) {
        const a = idx[i] * 3;
        const c = idx[i + 1] * 3;
        const e = idx[i + 2] * 3;
        v0.set(pos[a], pos[a + 1], pos[a + 2]).applyMatrix4(ins.matrix);
        v1.set(pos[c], pos[c + 1], pos[c + 2]).applyMatrix4(ins.matrix);
        v2.set(pos[e], pos[e + 1], pos[e + 2]).applyMatrix4(ins.matrix);

        const [x0, y0] = project2D(v0, view);
        const [x1, y1] = project2D(v1, view);
        const [x2, y2] = project2D(v2, view);

        minX = Math.min(minX, x0, x1, x2);
        minY = Math.min(minY, y0, y1, y2);
        maxX = Math.max(maxX, x0, x1, x2);
        maxY = Math.max(maxY, y0, y1, y2);

        dParts.push(`M${x0.toFixed(2)},${y0.toFixed(2)}L${x1.toFixed(2)},${y1.toFixed(2)}L${x2.toFixed(2)},${y2.toFixed(2)}Z`);
      }
      if (dParts.length) {
        paths.push(`<path d="${dParts.join("")}" fill="#e4e4e7" stroke="#27272a" stroke-width="0.12" stroke-linejoin="round"/>`);
      }
    }
  }

  if (!Number.isFinite(minX)) {
    return new Blob([`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"></svg>`], { type: "image/svg+xml" });
  }

  const w = Math.max(1, maxX - minX);
  const h = Math.max(1, maxY - minY);
  const pad = Math.max(w, h) * 0.08;
  const vb = `${(minX - pad).toFixed(2)} ${(minY - pad).toFixed(2)} ${(w + pad * 2).toFixed(2)} ${(h + pad * 2).toFixed(2)}`;
  const svg = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="${(w + pad * 2).toFixed(2)}mm" height="${(h + pad * 2).toFixed(2)}mm">`,
    `  <title>${res.resolved.designation} (${view})</title>`,
    ...paths.map((p) => `  ${p}`),
    `</svg>`,
  ].join("\n");

  return new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
}
