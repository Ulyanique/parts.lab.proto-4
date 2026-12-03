import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { catalog } from "./catalog";
import { BuildResult, buildEntry, Quality, resolve } from "./engine/build";
import { reapplyMaterials } from "./engine/recolor";
import type { StageOptions } from "./viewer/stage";
import Sidebar from "./ui/Sidebar";
import Viewport from "./ui/Viewport";
import Inspector from "./ui/Inspector";
import { cn } from "./utils/cn";
import { buildShareUrl, readUrlState } from "./utils/urlState";

const EMPTY: Record<string, any> = {};
const EMPTY_S: Record<string, string> = {};

export default function App() {
  const initial = useMemo(() => readUrlState(location.search), []);
  const [selected, setSelected] = useState(initial.partId);
  const [values, setValues] = useState<Record<string, Record<string, any>>>(initial.values);
  const [slots, setSlots] = useState<Record<string, Record<string, string>>>(initial.slots);
  const [quality, setQuality] = useState<Quality>("standard");
  const [opts, setOpts] = useState<StageOptions>({ wire: false, section: "off", sectionPos: 0, explode: 0 });
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [hover, setHover] = useState<string | null>(null);
  const [result, setResult] = useState<BuildResult | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showLeft, setShowLeft] = useState(true);
  const [showRight, setShowRight] = useState(true);

  const def = catalog.parts[selected] ?? catalog.parts["iso4017"];
  const vals = values[def.id] ?? EMPTY;
  const sl = slots[def.id] ?? EMPTY_S;
  const resolved = useMemo(() => resolve(def, catalog, vals, sl), [def, vals, sl]);

  const geomKey = useMemo(() => `${def.id}|${quality}|${JSON.stringify(vals)}`, [def.id, quality, vals]);
  const lastGeomKey = useRef("");
  const lastResult = useRef<BuildResult | null>(null);

  useEffect(() => {
    let cancelled = false;

    if (lastResult.current && lastGeomKey.current === geomKey) {
      const fast = reapplyMaterials(lastResult.current, def, catalog, vals, sl);
      if (fast) {
        lastResult.current = fast;
        setResult(fast);
        setError(null);
        setBusy(false);
        return;
      }
    }

    setBusy(true);
    const t = setTimeout(() => {
      try {
        const r = buildEntry(def, catalog, vals, sl, quality);
        if (!cancelled) {
          lastGeomKey.current = geomKey;
          lastResult.current = r;
          setResult(r);
          setError(null);
        }
      } catch (e) {
        console.error(e);
        if (!cancelled) setError((e as Error).message);
      } finally {
        if (!cancelled) setBusy(false);
      }
    }, 80);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [def, vals, sl, quality, geomKey]);

  const select = useCallback((id: string) => {
    setSelected(id);
    setHidden(new Set());
    setHover(null);
    setOpts((o) => ({ ...o, explode: 0 }));
    history.replaceState(null, "", `?part=${id}`);
  }, []);

  const onValue = useCallback(
    (k: string, v: any) => setValues((s) => ({ ...s, [def.id]: { ...(s[def.id] ?? {}), [k]: v } })),
    [def.id],
  );
  const onSlot = useCallback(
    (k: string, v: string) => setSlots((s) => ({ ...s, [def.id]: { ...(s[def.id] ?? {}), [k]: v } })),
    [def.id],
  );
  const onReset = useCallback(() => {
    setValues((s) => {
      const next = { ...s };
      delete next[def.id];
      return next;
    });
    setSlots((s) => {
      const next = { ...s };
      delete next[def.id];
      return next;
    });
    history.replaceState(null, "", `?part=${def.id}`);
  }, [def.id]);

  const onCopyLink = useCallback(async () => {
    const shareUrl = buildShareUrl(location.href, def.id, resolved.values, resolved.slotVals);
    history.replaceState(null, "", shareUrl);
    try {
      await navigator.clipboard.writeText(shareUrl);
      return true;
    } catch {
      return false;
    }
  }, [def.id, resolved.values, resolved.slotVals]);

  const onToggle = useCallback(
    (g: string) =>
      setHidden((h) => {
        const n = new Set(h);
        if (n.has(g)) n.delete(g);
        else n.add(g);
        return n;
      }),
    [],
  );

  const hasCustomParams = Object.keys(vals).length > 0 || Object.keys(sl).length > 0;
  const gridCols =
    showLeft && showRight
      ? "grid-cols-[264px_minmax(0,1fr)_328px]"
      : showLeft
        ? "grid-cols-[264px_minmax(0,1fr)]"
        : showRight
          ? "grid-cols-[minmax(0,1fr)_328px]"
          : "grid-cols-[minmax(0,1fr)]";

  return (
    <div className="grid h-full grid-rows-[40px_1fr]">
      <header className="flex items-center justify-between border-b border-[var(--line)] bg-white px-4">
        <div className="flex items-center gap-3">
          <button type="button" className="btn !h-6 !px-2" data-on={showLeft} onClick={() => setShowLeft((v) => !v)} title="Показать/скрыть каталог">
            Каталог
          </button>
          <span className="mono text-[12px] font-bold tracking-[0.28em]">PARTGEN</span>
          <span className="label hidden md:inline">Параметрический генератор деталей · ISO · DIN · ГОСТ</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="label hidden sm:inline">Качество сетки</span>
          <div className="flex">
            {(
              [
                ["draft", "Черновик"],
                ["standard", "Стандарт"],
                ["fine", "Высокое"],
              ] as [Quality, string][]
            ).map(([q, l]) => (
              <button key={q} data-on={quality === q} className={cn("btn !h-6", q !== "draft" && "-ml-px")} onClick={() => setQuality(q)}>
                {l}
              </button>
            ))}
          </div>
          <button type="button" className="btn !h-6 !px-2" data-on={showRight} onClick={() => setShowRight((v) => !v)} title="Показать/скрыть инспектор">
            Инспектор
          </button>
        </div>
      </header>
      <main className={cn("grid min-h-0", gridCols)}>
        {showLeft && <Sidebar cat={catalog} selected={def.id} onSelect={select} />}
        <Viewport
          cat={catalog}
          result={result}
          designation={resolved.designation}
          title={def.name.ru}
          isAssembly={def.kind === "assembly"}
          opts={opts}
          hidden={hidden}
          hover={hover}
          busy={busy}
          error={error ?? resolved.error ?? null}
          onOpts={setOpts}
        />
        {showRight && (
          <Inspector
            cat={catalog}
            def={def}
            resolved={resolved}
            result={result}
            hidden={hidden}
            hasCustomParams={hasCustomParams}
            onValue={onValue}
            onSlot={onSlot}
            onReset={onReset}
            onCopyLink={onCopyLink}
            onToggle={onToggle}
            onHover={setHover}
          />
        )}
      </main>
    </div>
  );
}
