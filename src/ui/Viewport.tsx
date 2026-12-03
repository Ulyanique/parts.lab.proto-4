import { useEffect, useRef } from "react";
import { BuildResult, Catalog } from "../engine/build";
import { Stage, StageOptions, ViewPreset } from "../viewer/stage";
import { download } from "../export/exporters";

interface Props {
  cat: Catalog;
  result: BuildResult | null;
  designation: string;
  title: string;
  isAssembly: boolean;
  opts: StageOptions;
  hidden: Set<string>;
  hover: string | null;
  busy: boolean;
  error: string | null;
  onOpts: (o: StageOptions) => void;
}

export default function Viewport({ cat, result, designation, title, isAssembly, opts, hidden, hover, busy, error, onOpts }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const lastId = useRef("");

  useEffect(() => {
    const s = new Stage(host.current!);
    s.setMaterialDefs(cat.materials);
    stage.current = s;
    (window as any).__stage = s;
    return () => {
      s.dispose();
      stage.current = null;
    };
  }, [cat]);

  useEffect(() => {
    const s = stage.current;
    if (!s || !result) return;
    s.setModel(result, result.id !== lastId.current);
    lastId.current = result.id;
    s.setHidden(hidden);
  }, [result]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => stage.current?.applyOptions(opts), [opts]);
  useEffect(() => stage.current?.setHidden(hidden), [hidden]);
  useEffect(() => stage.current?.setHover(hover), [hover]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "1" || k === "r") stage.current?.setView("iso");
      else if (k === "2") stage.current?.setView("front");
      else if (k === "3") stage.current?.setView("top");
      else if (k === "4") stage.current?.setView("right");
      else if (k === "w") onOpts({ ...opts, wire: !opts.wire });
      else if (k === "x") onOpts({ ...opts, section: opts.section === "off" ? "y" : "off" });
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [opts, onOpts]);

  const view = (v: ViewPreset) => stage.current?.setView(v);
  const set = (p: Partial<StageOptions>) => onOpts({ ...opts, ...p });

  return (
    <div className="relative h-full min-h-0 min-w-0 overflow-hidden" style={{ background: "radial-gradient(ellipse at 50% 38%, #f4f5f7 0%, #dcdee2 52%, #c2c5cb 100%)" }}>
      <div ref={host} className="absolute inset-0" />

      <div className="pointer-events-none absolute left-4 top-3 max-w-[70%]">
        <div className="mono text-[13px] font-semibold text-zinc-900">{designation}</div>
        <div className="text-[11px] text-zinc-600">{title}</div>
      </div>

      <div className="pointer-events-none absolute right-4 top-3 text-right text-[10px] leading-4 text-zinc-500">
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
        <div>ЛКМ — вращение · ПКМ — сдвиг · колесо — масштаб · 1–4 / W / X</div>
      </div>
      {error && (
        <div className="absolute left-1/2 top-1/2 max-w-md -translate-x-1/2 -translate-y-1/2 border border-red-700 bg-white p-3 text-[11px] text-red-800">
          <div className="label mb-1 text-red-700">Ошибка генерации</div>
          <div className="mono break-words">{error}</div>
        </div>
      )}

      <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-px border border-[var(--line)] bg-white/90 p-1 backdrop-blur">
        {(["iso", "front", "top", "right"] as ViewPreset[]).map((v) => (
          <button key={v} className="btn !h-6 !border-transparent" onClick={() => view(v)}>
            {{ iso: "ISO", front: "СПЕРЕДИ", top: "СВЕРХУ", right: "СПРАВА" }[v]}
          </button>
        ))}
        <span className="mx-1 h-4 w-px bg-zinc-300" />
        <button className="btn !h-6 !border-transparent" data-on={opts.wire} onClick={() => set({ wire: !opts.wire })}>
          СЕТКА
        </button>
        <button className="btn !h-6 !border-transparent" data-on={opts.section !== "off"} onClick={() => set({ section: opts.section === "off" ? "y" : "off" })}>
          РАЗРЕЗ
        </button>
        {opts.section !== "off" && (
          <>
            {(["x", "y", "z"] as const).map((a) => (
              <button key={a} className="btn mono !h-6 !border-transparent !px-2" data-on={opts.section === a} onClick={() => set({ section: a })}>
                {a.toUpperCase()}
              </button>
            ))}
            <input type="range" min={-1} max={1} step={0.01} value={opts.sectionPos} onChange={(e) => set({ sectionPos: +e.target.value })} className="mx-1 !w-24" />
          </>
        )}
        {isAssembly && (
          <>
            <span className="mx-1 h-4 w-px bg-zinc-300" />
            <span className="label px-1">разнесение</span>
            <input type="range" min={0} max={1} step={0.01} value={opts.explode} onChange={(e) => set({ explode: +e.target.value })} className="mx-1 !w-24" />
          </>
        )}
        <span className="mx-1 h-4 w-px bg-zinc-300" />
        <button
          className="btn !h-6 !border-transparent"
          onClick={() => {
            const url = stage.current?.snapshot();
            if (!url) return;
            fetch(url)
              .then((r) => r.blob())
              .then((b) => download(b, `${designation.replace(/[^\p{L}\p{N}.×-]+/gu, "_")}.png`));
          }}
        >
          PNG
        </button>
      </div>

    </div>
  );
}
