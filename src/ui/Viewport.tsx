import { useEffect, useRef, useState } from "react";
import { BuildResult, Catalog } from "../engine/build";
import { Stage, StageOptions, ViewPreset } from "../viewer/stage";
import type { ProjectedAxis } from "../viewer/axes";
import { download } from "../export/exporters";
import { sanitizeFilename } from "../utils/format";
import ViewportToolbar from "./viewport/ViewportToolbar";
import AxesIndicator from "./viewport/AxesIndicator";

interface Props {
  cat: Catalog;
  appearanceLabel?: string;
  result: BuildResult | null;
  designation: string;
  title: string;
  isAssembly: boolean;
  opts: StageOptions;
  hidden: Set<string>;
  hover: string | null;
  busy: boolean;
  stale: boolean;
  error: string | null;
  onOpts: (o: StageOptions) => void;
}

export default function Viewport({ cat, appearanceLabel, result, designation, title, isAssembly, opts, hidden, hover, busy, stale, error, onOpts }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const lastId = useRef("");
  const [axes, setAxes] = useState<ProjectedAxis[]>([]);

  useEffect(() => {
    const s = new Stage(host.current!);
    s.onAxes(setAxes);
    stage.current = s;
    (window as any).__stage = s;
    return () => {
      s.onAxes(null);
      s.dispose();
      stage.current = null;
      if ((window as any).__stage === s) delete (window as any).__stage;
      lastId.current = "";
    };
  }, []);

  useEffect(() => { stage.current?.setMaterialDefs(cat.materials); }, [cat.materials]);

  useEffect(() => {
    const s = stage.current;
    if (!s || !result) return;
    s.setModel(result, result.id !== lastId.current);
    lastId.current = result.id;
    s.setHidden(hidden);
  }, [result]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => stage.current?.applyOptions(opts), [opts, cat]);
  useEffect(() => stage.current?.setHidden(hidden), [hidden, cat]);
  useEffect(() => stage.current?.setHover(hover), [hover, cat]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.defaultPrevented || (e.target instanceof Element && e.target.closest("dialog[open]"))) return;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "1" || k === "r") stage.current?.setView("iso");
      else if (k === "2") stage.current?.setView("front");
      else if (k === "3") stage.current?.setView("top");
      else if (k === "4") stage.current?.setView("right");
      else if (k === "w") onOpts({ ...opts, wire: !opts.wire });
      else if (k === "b") onOpts({ ...opts, bbox: !opts.bbox });
      else if (k === "o") onOpts({ ...opts, ortho: !opts.ortho });
      else if (k === "x") onOpts({ ...opts, section: opts.section === "off" ? "y" : "off" });
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [opts, onOpts]);

  const view = (v: ViewPreset) => stage.current?.setView(v);
  const set = (p: Partial<StageOptions>) => onOpts({ ...opts, ...p });

  return (
    <div className="viewport relative h-full min-h-0 min-w-0 overflow-hidden" style={{ background: "radial-gradient(ellipse at 50% 38%, #f4f5f7 0%, #dcdee2 52%, #c2c5cb 100%)" }}>
      <div ref={host} className="absolute inset-0" />

      <div className="viewport-heading pointer-events-none absolute left-4 top-3 max-w-[70%]">
        <div className="mono text-[13px] font-semibold text-zinc-900">{designation}</div>
        <div className="text-[11px] text-zinc-600">{title}</div>
        {appearanceLabel && <div className="mt-1 text-[10px] text-amber-800">LABS partial · {appearanceLabel} · только внешний вид, плотность от детали</div>}
      </div>

      <div className="viewport-stats pointer-events-none absolute right-4 top-3 text-right text-[10px] leading-4 text-zinc-500">
        {busy ? (
          <div className="flex items-center justify-end gap-2 uppercase tracking-[0.16em] text-zinc-800">
            <span className="inline-block h-1.5 w-1.5 animate-pulse bg-zinc-900" /> генерация
          </div>
        ) : (
          result && (
            <div className="mono">
              {result.triangles.toLocaleString("ru-RU")} △ · {result.ms.toFixed(0)} мс
            </div>
          )
        )}
        {result && result.warnings.length > 0 && (
          <div className="pointer-events-auto cursor-help text-amber-700" title={result.warnings.join("\n")}>
            ⚠ {result.warnings[0]}
            {result.warnings.length > 1 ? ` (+${result.warnings.length - 1})` : ""}
          </div>
        )}
        <div className="pointer-fine-hint">ЛКМ — вращение · ПКМ — сдвиг · колесо — масштаб · 1–4 / O / B / W / X</div>
        <div className="pointer-coarse-hint">Один палец — вращение · два — масштаб и сдвиг</div>
      </div>
      {stale && (
        <div role="status" className="viewport-status pointer-events-none absolute bottom-14 left-3 border border-amber-600 bg-amber-50 px-2 py-1 text-[11px] text-amber-900">
          Показана предыдущая модель. Экспорт недоступен до успешного построения.
        </div>
      )}
      {error && (
        <div className="absolute left-1/2 top-1/2 max-w-md -translate-x-1/2 -translate-y-1/2 border border-red-700 bg-white p-3 text-[11px] text-red-800">
          <div className="label mb-1 text-red-700">Ошибка генерации</div>
          <div className="mono break-words">{error}</div>
        </div>
      )}

      <AxesIndicator axes={axes} onView={view} />

      <ViewportToolbar
        canSnapshot={Boolean(result) && !stale}
        isAssembly={isAssembly}
        opts={opts}
        onView={view}
        onOpts={set}
        onSnapshot={() => {
          if (!result || stale) return;
          const url = stage.current?.snapshot();
          if (!url) return;
          fetch(url)
            .then((r) => r.blob())
            .then((b) => download(b, `${sanitizeFilename(designation)}.png`));
        }}
      />
    </div>
  );
}
