import type { BuildResult, Catalog } from "../engine/build";

function csvCell(value: string | number): string {
  const s = String(value);
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Формирует спецификацию (BOM) в формате CSV (разделитель `;` для Excel) с UTF-8 BOM.
 */
export function buildBomCsv(res: BuildResult, cat: Catalog): string {
  const groups = new Map<string, { name: string; count: number; mass: number; materials: Set<string> }>();
  for (const ins of res.instances) {
    const existing = groups.get(ins.group);
    if (existing) {
      existing.count += 1;
      existing.mass += ins.part.mass;
    } else {
      const materials = new Set(ins.part.bodies.map((b) => cat.materials[b.material]?.name ?? b.material));
      groups.set(ins.group, { name: ins.name, count: 1, mass: ins.part.mass, materials });
    }
  }

  const lines: string[] = ["Позиция;Наименование;Кол-во;Материалы;Масса, г"];
  let pos = 1;
  for (const g of groups.values()) {
    lines.push(
      [pos++, csvCell(g.name), g.count, csvCell([...g.materials].join(", ")), g.mass.toFixed(3)].join(";"),
    );
  }
  return "\uFEFF" + lines.join("\n") + "\n";
}
