import { buildCatalog, CategoryDef, MaterialDef } from "../engine/build";
import materials from "./materials.json";
import lists from "./lists.json";
import categories from "./categories.json";

/** Весь каталог — это JSON-файлы: parts/*.json (детали и сборки), tables/*.json (таблицы стандартов) */
const partMods = import.meta.glob("./parts/*.json", { eager: true, import: "default" });
const tableMods = import.meta.glob("./tables/*.json", { eager: true, import: "default" });
const partSrc = import.meta.glob("./parts/*.json", { eager: true, query: "?raw", import: "default" });

export const catalog = buildCatalog({
  parts: Object.values(partMods) as any[],
  tables: Object.values(tableMods) as any[],
  materials: materials as Record<string, MaterialDef>,
  lists: lists as Record<string, any>,
  categories: categories as CategoryDef[],
});

/** Исходный текст JSON детали (для вкладки «Источник») */
export const rawSource: Record<string, string> = {};
for (const [path, txt] of Object.entries(partSrc)) {
  const id = path.split("/").pop()!.replace(".json", "");
  rawSource[id] = txt as string;
}
