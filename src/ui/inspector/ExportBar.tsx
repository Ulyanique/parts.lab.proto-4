import { useState } from "react";
import { BuildResult, Catalog, PartDef } from "../../engine/build";
import { download, fileBase, toGLB, toJSON, toOBJZip, toSTL } from "../../export/exporters";
import { filterBuildResult } from "../../export/filter";
import { toProjectionSVG } from "../../export/svg";

interface Props {
  cat: Catalog;
  def: PartDef;
  result: BuildResult | null;
  hidden: Set<string>;
}

const FORMATS: [string, string][] = [
  ["stl", "STL"],
  ["obj", "OBJ"],
  ["glb", "GLB"],
  ["svg", "SVG"],
  ["json", "JSON"],
];

export default function ExportBar({ cat, def, result, hidden }: Props) {
  const [exporting, setExporting] = useState<string | null>(null);

  const visibleResult = result ? filterBuildResult(result, hidden) : null;
  const hasVisible = Boolean(visibleResult && visibleResult.instances.length > 0);
  const isFiltered = Boolean(result && visibleResult && visibleResult.instances.length < result.instances.length);

  const run = async (kind: string) => {
    if (!visibleResult || !hasVisible) return;
    setExporting(kind);
    try {
      await new Promise((r) => setTimeout(r, 20));
      const base = fileBase(visibleResult);
      if (kind === "stl") download(toSTL(visibleResult), `${base}.stl`);
      else if (kind === "obj") download(toOBJZip(visibleResult, cat), `${base}_obj.zip`);
      else if (kind === "glb") download(await toGLB(visibleResult, cat), `${base}.glb`);
      else if (kind === "svg") download(toProjectionSVG(visibleResult, "front"), `${base}.svg`);
      else if (kind === "json") download(toJSON(visibleResult, def, cat), `${base}.json`);
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="border-t border-[var(--line)] p-3">
      <div className="mb-2 flex items-center justify-between">
        <div className="label">Экспорт модели</div>
        {isFiltered && visibleResult && result && (
          <span className="mono text-[10px] text-amber-700">
            видимых: {visibleResult.instances.length}/{result.instances.length}
          </span>
        )}
      </div>
      <div className="grid grid-cols-5 gap-1">
        {FORMATS.map(([k, l]) => (
          <button key={k} className="btn mono" disabled={!hasVisible || !!exporting} onClick={() => run(k)}>
            {exporting === k ? "…" : l}
          </button>
        ))}
      </div>
      <div className="mt-2 text-[10px] leading-4 text-zinc-400">
        Триангулированная сетка, мм, ось Z вверх. GLB — PBR-материалы, м, Y вверх. Формат B-rep (STEP) не поддерживается.
      </div>
    </div>
  );
}
