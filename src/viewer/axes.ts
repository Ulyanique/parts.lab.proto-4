import { Quaternion, Vector3 } from "three";

export interface ProjectedAxis {
  id: "X" | "Y" | "Z";
  color: string;
  x: number; // -1..1 (вправо)
  y: number; // -1..1 (вниз, для SVG)
  z: number; // глубина (больше = ближе к камере)
}

const AXES: { id: "X" | "Y" | "Z"; color: string; vec: [number, number, number] }[] = [
  { id: "X", color: "#dc2626", vec: [1, 0, 0] },
  { id: "Y", color: "#16a34a", vec: [0, 1, 0] },
  { id: "Z", color: "#2563eb", vec: [0, 0, 1] },
];

/**
 * Проецирует мировые оси X/Y/Z в систему координат экрана по кватерниону камеры,
 * отсортированные от дальних к ближним (для корректного наложения в SVG).
 */
export function projectAxes(cameraQuat: Quaternion): ProjectedAxis[] {
  const inv = cameraQuat.clone().invert();
  const v = new Vector3();
  return AXES.map(({ id, color, vec }) => {
    v.set(vec[0], vec[1], vec[2]).applyQuaternion(inv);
    return {
      id,
      color,
      x: v.x,
      y: -v.y, // SVG Y направлен вниз
      z: v.z,
    };
  }).sort((a, b) => a.z - b.z);
}
