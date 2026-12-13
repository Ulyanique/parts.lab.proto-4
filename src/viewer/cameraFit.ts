/** Scale vertical framing so the bounding sphere fits the shorter viewport side. */
export function framingScale(aspect: number): number {
  return 1 / Math.min(1, Math.max(aspect, 1e-6));
}

export function fitHalfHeight(radius: number, aspect: number): number {
  return radius * 1.32 * framingScale(aspect);
}
