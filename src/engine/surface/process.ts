/**
 * Технологические процессы, которыми получена поверхность. По ним вьюер выбирает микрорельеф:
 * риски точения — только на точёных поверхностях, следы вытяжки — на калиброванном прутке и т. д.
 *
 * Коды — часть контракта `MeshData.surface` (proto-3 796b386): менять существующие нельзя,
 * новые добавляются только в конец списка. Код 0 — процесс не задан.
 */
export const SURFACE_PROCESSES = [
  "forged", // 1 — холодная или горячая высадка, штамповка в закрытом штампе
  "trimmed", // 2 — обрезка граней шестигранника после высадки
  "turned", // 3 — точение
  "ground", // 4 — шлифование
  "polished", // 5 — полирование, суперфиниш
  "rolled", // 6 — накатывание резьбы
  "tapped", // 7 — нарезание резьбы метчиком
  "drawn", // 8 — калиброванный (тянутый) пруток или проволока
  "stamped", // 9 — поверхность листового проката после вырубки
  "sheared", // 10 — кромка после вырубки или пробивки
  "molded", // 11 — литьё под давлением, формование
  "milled", // 12 — фрезерование
] as const;

export type SurfaceProcess = (typeof SURFACE_PROCESSES)[number];

/** Код процесса для атрибута сетки: позиция в списке + 1. */
export function surfaceCode(p: SurfaceProcess): number {
  const code = SURFACE_PROCESSES.indexOf(p) + 1;
  if (!code) throw new Error(`surface: unknown process ${p}`);
  return code;
}

/** Процесс по коду; 0 и неизвестные коды — `null`. */
export function surfaceProcess(code: number): SurfaceProcess | null {
  return SURFACE_PROCESSES[code - 1] ?? null;
}

export const SURFACE_LABELS: Record<SurfaceProcess, string> = {
  forged: "высадка, штамповка",
  trimmed: "обрезка граней",
  turned: "точение",
  ground: "шлифование",
  polished: "полирование",
  rolled: "накатывание резьбы",
  tapped: "нарезание резьбы метчиком",
  drawn: "калиброванный пруток",
  stamped: "листовой прокат",
  sheared: "вырубка, срез",
  molded: "формование",
  milled: "фрезерование",
};
