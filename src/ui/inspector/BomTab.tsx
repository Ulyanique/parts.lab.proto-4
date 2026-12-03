import { useMemo } from "react";
import { BuildResult, Catalog } from "../../engine/build";
import { buildBomCsv } from "../../export/bomCsv";
import { download, fileBase } from "../../export/exporters";

interface Props {
  cat: Catalog;
  result: BuildResult | null;
  hidden: Set<string>;
  canExport: boolean;
  fmtMass: (g: number) => string;
  onToggle: (group: string) => void;
  onShowAll: () => void;
  onHover: (group: string | null) => void;
}

export default function BomTab({ cat, result, hidden, canExport, fmtMass, onToggle, onShowAll, onHover }: Props) {
  const groups = useMemo(() => {
    if (!result) return [];
    const m = new Map<string, { name: string; count: number; mass: number; part: BuildResult["instances"][number]["part"] }>();
    for (const ins of result.instances) {
      const g = m.get(ins.group);
      if (g) {
        g.count++;
        g.mass += ins.part.mass;
      } else {
        m.set(ins.group, { name: ins.name, count: 1, mass: ins.part.mass, part: ins.part });
      }
    }
    return [...m.entries()];
  }, [result]);

  return (
    <div>
      {result && (
        <div className="mb-2 flex items-center justify-between border border-[var(--line)] bg-[var(--paper)] px-2 py-1 text-[10.5px]">
          <span className="text-zinc-600">
            {hidden.size > 0 ? `Скрыто групп: ${hidden.size}` : `Групп в составе: ${groups.length}`}
          </span>
          <div className="flex items-center gap-1">
            {hidden.size > 0 && (
              <button type="button" className="btn !h-5 !px-1.5 !text-[10px]" onClick={onShowAll}>
                Показать все
              </button>
            )}
            <button
              type="button"
              className="btn mono !h-5 !px-1.5 !text-[10px]"
              disabled={!canExport}
              title="Скачать спецификацию (BOM) в CSV для Excel"
              onClick={() =>
                canExport && download(new Blob([buildBomCsv(result, cat)], { type: "text/csv;charset=utf-8" }), `${fileBase(result)}_bom.csv`)
              }
            >
              CSV
            </button>
          </div>
        </div>
      )}
      {groups.map(([gid, g]) => (
        <div key={gid} className="mb-2 border border-[var(--line)]" onMouseEnter={() => onHover(gid)} onMouseLeave={() => onHover(null)}>
          <div className="flex items-center gap-2 bg-[var(--paper)] px-2 py-1.5">
            <button className="mono h-5 w-5 border border-zinc-300 bg-white text-[10px] leading-none" title="Показать / скрыть" onClick={() => onToggle(gid)}>
              {hidden.has(gid) ? "○" : "●"}
            </button>
            <div className="min-w-0 flex-1 truncate text-[11.5px] font-medium">{g.name}</div>
            <div className="mono text-[11px] text-zinc-700">×{g.count}</div>
          </div>
          {g.part.bodies.map((b, i) => (
            <div key={i} className="grid grid-cols-[1fr_auto] gap-x-2 border-t border-zinc-200 px-2 py-1 text-[10.5px]">
              <div className="truncate text-zinc-600">{b.name}</div>
              <div className="mono text-right text-zinc-900">{b.mass.toFixed(3)} г</div>
              <div className="col-span-2 truncate text-[10px] text-zinc-400">{cat.materials[b.material]?.name}</div>
            </div>
          ))}
          <div className="mono border-t border-zinc-200 px-2 py-1 text-right text-[10.5px] text-zinc-700">Σ {fmtMass(g.mass)}</div>
        </div>
      ))}
    </div>
  );
}
