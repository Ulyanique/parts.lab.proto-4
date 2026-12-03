import { useState } from "react";
import { BuildResult, Catalog, PartDef } from "../../engine/build";
import { download, fileBase, toGLB, toJSON, toOBJZip, toSTL } from "../../export/exporters";

interface Props {
  cat: Catalog;
  def: PartDef;
  result: BuildResult | null;
}

const FORMATS: [string, string][] = [
  ["stl", "STL"],
  ["obj", "OBJ"],
  ["glb", "GLB"],
  ["json", "JSON"],
];

export default function ExportBar({ cat, def, result }: Props) {
  const [exporting, setExporting] = useState<string | null>(null);

  const run = async (kind: string) => {
    if (!result) return;
    setExporting(kind);
    try {
      await new Promise((r) => setTimeout(r, 20));
      const base = fileBase(result);
      if (kind === "stl") download(toSTL(result), `${base}.stl`);
      else if (kind === "obj") download(toOBJZip(result, cat), `${base}_obj.zip`);
      else if (kind === "glb") download(await toGLB(result, cat), `${base}.glb`);
      else if (kind === "json") download(toJSON(result, def, cat), `${base}.json`);
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="border-t border-[var(--line)] p-3">
      <div className="label mb-2">Экспорт модели</div>
      <div className="grid grid-cols-4 gap-1.5">
        {FORMATS.map(([k, l]) => (
          <button key={k} className="btn mono" disabled={!result || !!exporting} onClick={() => run(k)}>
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
