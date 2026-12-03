import { describe, expect, it } from "vitest";
import { catalog } from "../index";
import { CategoryDef, resolve } from "../../engine/build";

function collectCategoryIds(cats: CategoryDef[]): Set<string> {
  const ids = new Set<string>();
  const walk = (list: CategoryDef[]) => {
    for (const c of list) {
      ids.add(c.id);
      if (c.children) walk(c.children);
    }
  };
  walk(cats);
  return ids;
}

describe("catalog integrity", () => {
  const categoryIds = collectCategoryIds(catalog.categories);
  const parts = Object.values(catalog.parts);

  it("loads all catalog parts, tables, materials, and categories", () => {
    expect(parts.length).toBeGreaterThanOrEqual(20);
    expect(Object.keys(catalog.tables).length).toBeGreaterThanOrEqual(8);
    expect(Object.keys(catalog.materials).length).toBeGreaterThanOrEqual(5);
    expect(categoryIds.size).toBeGreaterThan(0);
  });

  it("validates references (categories, tables, materials, assembly refs) for every part", () => {
    for (const p of parts) {
      expect(p.id).toBeTruthy();
      expect(["part", "assembly"]).toContain(p.kind);
      expect(p.name?.ru).toBeTruthy();
      expect(p.name?.en).toBeTruthy();
      if (!p.hidden) {
        expect(categoryIds.has(p.category), `Unknown category "${p.category}" in part "${p.id}"`).toBe(true);
      }
      if (p.table) {
        expect(catalog.tables[p.table.ref], `Missing table "${p.table.ref}" in part "${p.id}"`).toBeDefined();
      }
      for (const [slotKey, slot] of Object.entries(p.slots || {})) {
        expect(catalog.materials[slot.default], `Missing default material "${slot.default}" in "${p.id}.${slotKey}"`).toBeDefined();
        for (const opt of slot.options) {
          expect(catalog.materials[opt], `Missing material option "${opt}" in "${p.id}.${slotKey}"`).toBeDefined();
        }
      }
      if (p.kind === "assembly") {
        for (const comp of p.components || []) {
          expect(catalog.parts[comp.ref], `Missing component ref "${comp.ref}" in assembly "${p.id}"`).toBeDefined();
        }
      }
    }
  });

  it("resolves every part with default parameters without errors", () => {
    for (const p of parts) {
      const r = resolve(p, catalog, {}, {});
      expect(r.error, `Resolve error in "${p.id}": ${r.error}`).toBeUndefined();
      expect(r.designation).toBeTruthy();
    }
  });
});
