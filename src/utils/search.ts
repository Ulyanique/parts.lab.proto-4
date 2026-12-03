import type { PartDef } from "../engine/build";

/**
 * Проверяет соответствие детали поисковому запросу (все токены через пробел должны встречаться
 * в id, русском/английском названии, обозначениях или тегах).
 */
export function matchesPart(part: Pick<PartDef, "id" | "name" | "designations" | "tags">, query: string): boolean {
  const trimmed = query.trim();
  if (!trimmed) return true;
  const hay = [part.id, part.name.ru, part.name.en, ...part.designations, ...(part.tags || [])].join(" ").toLowerCase();
  return trimmed
    .toLowerCase()
    .split(/\s+/)
    .every((token) => hay.includes(token));
}
