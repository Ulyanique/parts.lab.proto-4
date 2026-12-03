import { buildCatalog, CategoryDef, MaterialDef, PartDef } from "../engine/build";
import materials from "./materials.json";
import lists from "./lists.json";
import categories from "./categories.json";

/** Весь каталог — это JSON-файлы: parts/*.json (детали и сборки), tables/*.json (таблицы стандартов) */
const partMods = import.meta.glob("./parts/*.json", { eager: true, import: "default" });
const tableMods = import.meta.glob("./tables/*.json", { eager: true, import: "default" });

const rawById: Record<string, unknown> = {};
for (const [path, mod] of Object.entries(partMods)) {
  const id = path.split("/").pop()!.replace(".json", "");
  rawById[id] = mod;
}

export const catalog = buildCatalog({
  parts: Object.values(partMods) as any[],
  tables: Object.values(tableMods) as any[],
  materials: materials as Record<string, MaterialDef>,
  lists: lists as Record<string, any>,
  categories: categories as CategoryDef[],
});

/** Форматированный исходный JSON детали (без дублирования ?raw-строк в бандле) */
export function getPartJson(def: PartDef): string {
  return JSON.stringify(rawById[def.id] ?? def, null, 2);
}
