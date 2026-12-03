/** Форматирование массы в граммах или килограммах */
export function fmtMass(g: number): string {
  return g >= 1000 ? `${(g / 1000).toFixed(3)} кг` : g >= 100 ? `${g.toFixed(1)} г` : `${g.toFixed(2)} г`;
}

/** Форматирование объёма из мм³ в см³ */
export function fmtVolume(mm3: number): string {
  return `${(mm3 / 1000).toFixed(mm3 > 1e5 ? 1 : 2)} см³`;
}

/** Форматирование габаритов X × Y × Z в мм */
export function fmtDimensions(size: number[]): string {
  return size.map((v) => v.toFixed(v >= 100 ? 1 : 2)).join(" × ");
}

/** Безопасное имя файла на основе обозначения детали */
export function sanitizeFilename(name: string): string {
  return name.replace(/[^\p{L}\p{N}.×-]+/gu, "_").replace(/^_+|_+$/g, "");
}
