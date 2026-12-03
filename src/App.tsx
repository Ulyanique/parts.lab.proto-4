import { useCallback, useEffect, useMemo, useState } from "react";
import { catalog } from "./catalog";
import { BuildResult, buildEntry, Quality, resolve } from "./engine/build";
import type { StageOptions } from "./viewer/stage";
import Sidebar from "./ui/Sidebar";
import Viewport from "./ui/Viewport";
import Inspector from "./ui/Inspector";
import { cn } from "./utils/cn";

const EMPTY: Record<string, any> = {};
const EMPTY_S: Record<string, string> = {};

export default function App() {
  const [selected, setSelected] = useState(() => new URLSearchParams(location.search).get("part") || "iso4017");
  const [values, setValues] = useState<Record<string, Record<string, any>>>(() => {
    // глубокие ссылки: ?part=gear_spur&p.beta=20&p.z=30
    const q = new URLSearchParams(location.search);
    const v: Record<string, any> = {};
    q.forEach((val, key) => {
      if (key.startsWith("p.")) v[key.slice(2)] = val !== "" && Number.isFinite(Number(val)) ? Number(val) : val;
    });
    return Object.keys(v).length ? { [q.get("part") || "iso4017"]: v } : {};
  });
  const [slots, setSlots] = useState<Record<string, Record<string, string>>>({});
  const [quality, setQuality] = useState<Quality>("standard");
  const [opts, setOpts] = useState<StageOptions>({ wire: false, section: "off", sectionPos: 0, explode: 0 });
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [hover, setHover] = useState<string | null>(null);
  const [result, setResult] = useState<BuildResult | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const def = catalog.parts[selected] ?? catalog.parts["iso4017"];
  const vals = values[def.id] ?? EMPTY;
  const sl = slots[def.id] ?? EMPTY_S;
  const resolved = useMemo(() => resolve(def, catalog, vals, sl), [def, vals, sl]);

  useEffect(() => {
    let cancelled = false;
    setBusy(true);
    const t = setTimeout(() => {
      try {
        const r = buildEntry(def, catalog, vals, sl, quality);
        if (!cancelled) {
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
  }, [def, vals, sl, quality]);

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

  return (
    <div className="grid h-full grid-rows-[40px_1fr]">
      <header className="flex items-center justify-between border-b border-[var(--line)] bg-white px-4">
        <div className="flex items-baseline gap-4">
          <span className="mono text-[12px] font-bold tracking-[0.28em]">PARTGEN</span>
          <span className="label hidden md:inline">Параметрический генератор деталей · ISO · DIN · ГОСТ</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="label">Качество сетки</span>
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
        </div>
      </header>
      <main className="grid min-h-0 grid-cols-[264px_minmax(0,1fr)_328px]">
        <Sidebar cat={catalog} selected={def.id} onSelect={select} />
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
        <Inspector cat={catalog} def={def} resolved={resolved} result={result} hidden={hidden} onValue={onValue} onSlot={onSlot} onToggle={onToggle} onHover={setHover} />
      </main>
    </div>
  );
}
