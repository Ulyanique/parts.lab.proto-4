import type { PartDef, Quality } from "./build";

/** Identity includes the full edited definition and every input affecting an export. */
export function buildKey(
  def: PartDef,
  values: Record<string, unknown>,
  slots: Record<string, string>,
  quality: Quality,
): string {
  return JSON.stringify([def, values, slots, quality]);
}

export function isBuildCurrent(completedKey: string | undefined, currentKey: string, error: unknown): boolean {
  return completedKey === currentKey && !error;
}
