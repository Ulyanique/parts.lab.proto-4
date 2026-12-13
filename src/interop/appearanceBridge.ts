import type { Catalog, MaterialDef } from "../engine/build";
import { graphBoundary, type RawDialect } from "./graphBoundary";
import type { MaterialPackage } from "./material";

type Field = "color" | "metalness" | "roughness" | "clearcoat" | "clearcoatRoughness" | "iridescence" | "iridescenceIOR" | "iridescenceThickness";
export interface AppearanceBridge {
  schema: "labs.appearance-bridge/1";
  status: "partial";
  source: MaterialPackage;
  patch: Partial<Pick<MaterialDef, Field>>;
  diagnostics: { code: string; path: string; message: string }[];
}

/** Только постоянные каналы: никакой выборки шума, усреднения, GLSL или inference плотности. */
export function inspectAppearance(text: string, rawDialect?: RawDialect): AppearanceBridge {
  const { pkg, nodes, output, matgen } = graphBoundary(text, rawDialect);
  const patch: AppearanceBridge["patch"] = {};
  const diagnostics: AppearanceBridge["diagnostics"] = [];
  const note = (code: string, path: string, message: string) => diagnostics.push({ code, path, message });
  const read = (key: string, fallback: unknown): unknown => {
    const link = output.links[key];
    if (link) {
      const n = nodes.find((n) => n.id === link.node)!;
      const kind = n.type === (matgen ? "color" : "input.color") ? "color" : n.type === (matgen ? "value" : "input.value") ? "value" : undefined;
      if (kind && Object.keys(n.links).length === 0 && Object.keys(n.inputs).length === 0 && (!link.out || link.out === kind)) return n.params[kind] ?? (kind === "color" ? "#808080" : 0.5);
      note("procedural-channel", `output.${key}`, "Процедурный/неподдержанный канал не вычисляется; сохранено текущее значение детали.");
      return undefined;
    }
    return matgen ? output.inputs[key] ?? fallback : output.params[key] ?? fallback;
  };
  const number = (v: unknown, path: string, min = 0, max = 1): number | undefined => {
    if (v === undefined) return undefined;
    if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) throw new Error(`LABS bridge: ${path} вне диапазона ${min}…${max}`);
    return v;
  };
  const color = read(matgen ? "color" : "baseColor", matgen ? "#cccccc" : "#808080");
  if (color !== undefined) {
    if (typeof color !== "string" || !/^#[a-f0-9]{6}$/i.test(color)) throw new Error("LABS bridge: baseColor должен быть sRGB #rrggbb");
    patch.color = color;
  }
  for (const key of ["roughness", "metalness"] as const) {
    const value = number(read(key, key === "roughness" ? 0.5 : 0), key);
    if (value !== undefined) patch[key] = value;
  }
  const phys = matgen ? pkg.native!.document.phys as Record<string, unknown> : output.params;
  for (const [key, fallback] of [["clearcoat", 0], ["clearcoatRoughness", matgen ? 0.1 : 0.05], ["iridescence", 0], ["iridescenceIOR", 1.3]] as const) {
    const value = number(!matgen && key.startsWith("clearcoat") ? read(key, fallback) : phys[key] ?? fallback, key, key === "iridescenceIOR" ? 1 : 0, key === "iridescenceIOR" ? 3 : 1);
    if (value !== undefined) patch[key] = value;
  }
  const min = number(matgen ? 100 : phys.iridMin ?? 100, "iridMin", 0, 10000)!;
  const max = number(matgen ? phys.iridescenceThicknessMax ?? 400 : phys.iridMax ?? 400, "iridMax", 0, 10000)!;
  if (min > max) throw new Error("LABS bridge: reversed film range");
  patch.iridescenceThickness = [min, max];
  // Все непреносимые данные остаются в source; список имён виден до подтверждения.
  const mapped = new Set(["roughness", "metalness", matgen ? "color" : "baseColor", ...(!matgen ? ["clearcoat", "clearcoatRoughness"] : [])]);
  const omittedChannels = Object.keys(matgen ? output.inputs : output.links).filter((k) => !mapped.has(k));
  const ignoredPhys = Object.keys(phys).filter((k) => !["clearcoat", "clearcoatRoughness", "iridescence", "iridescenceIOR", "iridescenceThicknessMax", "iridMin", "iridMax", ...(!matgen ? [...mapped] : [])].includes(k));
  if (pkg.appearance || pkg.engineering) note("envelope-metadata-ignored", "envelope", "appearance/engineering из envelope не используются: PBR извлечён только из native констант; инженерные свойства остаются от детали.");
  note("unsupported-data", "native", `Не перенесены: ${[...new Set([...omittedChannels, ...ignoredPhys])].join(", ") || "прочие узлы"}. Граф, normal/height/AO, прозрачность, sheen и анизотропия не запекаются и не исполняются.`);
  note("engineering-preserved", "engineering", "Плотность, масса, геометрия и паспорт остаются от детали. Даже density из лаборатории не применяется.");
  note("local-look", "scope", "Частичный непрозрачный вид: неизвестные PBR-каналы сохранены от детали; её micro/process shader скрыты для этого вида. Изменение только в этой сессии/детали, для всех тел с выбранным material ID. Ссылка/JSON детали этот вид не сохраняют; GLB сохраняет только итоговые PBR-факторы.");
  return { schema: "labs.appearance-bridge/1", status: "partial", source: pkg, patch, diagnostics };
}

/** Меняем только внешний вид; исходный каталог и инженерный result остаются неизменными. */
export function appearanceCatalog(cat: Catalog, materialId: string, bridge: AppearanceBridge): Catalog {
  if (!Object.prototype.hasOwnProperty.call(cat.materials, materialId)) throw new Error("LABS bridge: неизвестный базовый материал");
  // Перепроверка источника: ни density, ни произвольные поля patch не могут пройти эту границу.
  const checked = inspectAppearance(JSON.stringify(bridge.source));
  const base = cat.materials[materialId];
  const def: MaterialDef = { ...base, ...checked.patch, micro: "none", cover: 1 };
  return { ...cat, materials: { ...cat.materials, [materialId]: def } };
}
