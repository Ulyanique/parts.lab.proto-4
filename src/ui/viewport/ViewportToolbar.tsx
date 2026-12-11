import type { StageOptions, ViewPreset } from "../../viewer/stage";

interface Props {
  isAssembly: boolean;
  opts: StageOptions;
  onView: (v: ViewPreset) => void;
  onOpts: (p: Partial<StageOptions>) => void;
  onSnapshot: () => void;
  canSnapshot: boolean;
}

const VIEWS: [ViewPreset, string][] = [
  ["iso", "ISO"],
  ["front", "СПЕРЕДИ"],
  ["top", "СВЕРХУ"],
  ["right", "СПРАВА"],
];

export default function ViewportToolbar({ isAssembly, opts, onView, onOpts, onSnapshot, canSnapshot }: Props) {
  return (
    <div role="toolbar" aria-label="Инструменты 3D" className="viewport-toolbar flex flex-wrap justify-center items-center gap-1 border border-[var(--line)] bg-white/90 p-1 backdrop-blur">
      {VIEWS.map(([v, label]) => (
        <button key={v} className="btn !h-6 !border-transparent" onClick={() => onView(v)}>
          {label}
        </button>
      ))}
      <span className="mx-1 h-4 w-px bg-zinc-300" />
      <button
        className="btn !h-6 !border-transparent"
        data-on={Boolean(opts.ortho)}
        onClick={() => onOpts({ ortho: !opts.ortho })}
        title="Переключить проекцию: Перспектива / Ортографическая (O)"
      >
        ОРТО
      </button>
      <button
        className="btn !h-6 !border-transparent"
        data-on={Boolean(opts.bbox)}
        onClick={() => onOpts({ bbox: !opts.bbox })}
        title="Показать / скрыть габаритный бокс (B)"
      >
        ГАБАРИТ
      </button>
      <button className="btn !h-6 !border-transparent" data-on={opts.wire} onClick={() => onOpts({ wire: !opts.wire })}>
        СЕТКА
      </button>
      <button
        className="btn !h-6 !border-transparent"
        data-on={opts.section !== "off"}
        onClick={() => onOpts({ section: opts.section === "off" ? "y" : "off" })}
      >
        РАЗРЕЗ
      </button>
      {opts.section !== "off" && (
        <>
          {(["x", "y", "z"] as const).map((a) => (
            <button key={a} className="btn mono !h-6 !border-transparent !px-2" data-on={opts.section === a} onClick={() => onOpts({ section: a })}>
              {a.toUpperCase()}
            </button>
          ))}
          <input
            type="range"
            aria-label="Положение разреза"
            min={-1}
            max={1}
            step={0.01}
            value={opts.sectionPos}
            onChange={(e) => onOpts({ sectionPos: +e.target.value })}
            className="mx-1 !w-24"
          />
        </>
      )}
      {isAssembly && (
        <>
          <span className="mx-1 h-4 w-px bg-zinc-300" />
          <span className="label px-1">разнесение</span>
          <input
            type="range"
            aria-label="Разнесение сборки"
            min={0}
            max={1}
            step={0.01}
            value={opts.explode}
            onChange={(e) => onOpts({ explode: +e.target.value })}
            className="mx-1 !w-24"
          />
        </>
      )}
      <span className="mx-1 h-4 w-px bg-zinc-300" />
      <button className="btn !h-6 !border-transparent" disabled={!canSnapshot} onClick={onSnapshot}>
        PNG
      </button>
    </div>
  );
}
