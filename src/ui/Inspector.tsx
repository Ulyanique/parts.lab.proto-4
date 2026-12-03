import { useEffect, useMemo, useState } from "react";
import { BuildResult, Catalog, ParamInfo, PartDef, Resolved } from "../engine/build";
import { download, fileBase, toGLB, toJSON, toOBJZip, toSTL } from "../export/exporters";
import { getPartJson } from "../catalog";
import { cn } from "../utils/cn";

interface Props {
  cat: Catalog;
  def: PartDef;
  resolved: Resolved;
  result: BuildResult | null;
  hidden: Set<string>;
  hasCustomParams: boolean;
  onValue: (key: string, v: any) => void;
  onSlot: (key: string, v: string) => void;
  onReset: () => void;
  onCopyLink: () => Promise<boolean>;
  onToggle: (group: string) => void;
  onHover: (group: string | null) => void;
}

const fmtMass = (g: number) => (g >= 1000 ? `${(g / 1000).toFixed(3)} кг` : g >= 100 ? `${g.toFixed(1)} г` : `${g.toFixed(2)} г`);

function NumField({ info, onCommit }: { info: ParamInfo; onCommit: (v: number) => void }) {
  const [draft, setDraft] = useState(String(info.value));
  useEffect(() => setDraft(String(info.value)), [info.value]);
  const commit = () => {
    const n = parseFloat(draft.replace(",", "."));
    if (Number.isFinite(n)) onCommit(n);
    else setDraft(String(info.value));
  };
  return (
    <div className="flex items-center gap-2">
      {info.min !== undefined && info.max !== undefined && (
        <input type="range" min={info.min} max={info.max} step={info.step || 0.01} value={info.value} onChange={(e) => onCommit(+e.target.value)} />
      )}
      <input
        type="number"
        value={draft}
        step={info.step || "any"}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && commit()}
        className="mono h-7 w-[84px] shrink-0 border border-[var(--line)] bg-white px-1.5 text-right text-[12px]"
      />
    </div>
  );
}

function ParamRow({ info, onValue }: { info: ParamInfo; onValue: (k: string, v: any) => void }) {
  if (info.hidden) return null;
  return (
    <div className="grid grid-cols-[104px_1fr] items-center gap-2 py-1.5">
      <label className="text-[11px] leading-[14px] text-zinc-600">
        {info.label}
        {info.unit ? <span className="text-zinc-400">, {info.unit}</span> : null}
      </label>
      {info.type === "select" ? (
        <select
          className="mono h-7 w-full border border-[var(--line)] bg-white px-1.5 text-[12px]"
          value={String(info.value)}
          onChange={(e) => onValue(info.key, info.options!.find((o) => String(o.v) === e.target.value)!.v)}
        >
          {info.options!.map((o) => (
            <option key={String(o.v)} value={String(o.v)}>
              {o.l}
            </option>
          ))}
        </select>
      ) : info.type === "toggle" ? (
        <label className="flex cursor-pointer items-center gap-2 text-[12px] text-zinc-700">
          <input
            type="checkbox"
            checked={Boolean(info.value)}
            onChange={(e) => onValue(info.key, e.target.checked)}
            className="h-3.5 w-3.5 accent-zinc-900"
          />
          <span>{info.value ? "Да" : "Нет"}</span>
        </label>
      ) : (
        <NumField info={info} onCommit={(v) => onValue(info.key, v)} />
      )}
    </div>
  );
}

export default function Inspector({
  cat,
  def,
  resolved,
  result,
  hidden,
  hasCustomParams,
  onValue,
  onSlot,
  onReset,
  onCopyLink,
  onToggle,
  onHover,
}: Props) {
  const [tab, setTab] = useState<"params" | "dims" | "bom" | "json">("params");
  const [exporting, setExporting] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const ok = await onCopyLink();
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };

  const groups = useMemo(() => {
    if (!result) return [];
    const m = new Map<string, { name: string; count: number; mass: number; part: BuildResult["instances"][number]["part"] }>();
    for (const ins of result.instances) {
      const g = m.get(ins.group);
      if (g) {
        g.count++;
        g.mass += ins.part.mass;
      } else m.set(ins.group, { name: ins.name, count: 1, mass: ins.part.mass, part: ins.part });
    }
    return [...m.entries()];
  }, [result]);

  const bb = result?.bbox;
  const size = bb ? bb.max.map((v, i) => v - bb.min[i]) : null;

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

  const tabs: [typeof tab, string][] = [
    ["params", "Параметры"],
    ["dims", "Размеры"],
    ["bom", "Состав"],
    ["json", "JSON"],
  ];

  return (
    <aside className="flex h-full min-h-0 flex-col border-l border-[var(--line)] bg-white">
      {/* паспорт */}
      <div className="border-b border-[var(--line)] p-3">
        <div className="mb-1 flex items-center justify-between gap-2">
          <div className="label">Обозначение</div>
          <div className="flex items-center gap-1">
            {hasCustomParams && (
              <button type="button" className="btn !h-5 !px-1.5 !text-[10px]" onClick={onReset} title="Сбросить параметры по умолчанию">
                Сброс
              </button>
            )}
            <button type="button" className="btn !h-5 !px-1.5 !text-[10px]" onClick={handleCopy} title="Скопировать ссылку на текущую конфигурацию">
              {copied ? "Скопировано" : "Ссылка"}
            </button>
          </div>
        </div>
        <div className="mono text-[13px] font-semibold leading-[18px] text-zinc-900">{resolved.designation}</div>
        <div className="mt-1 flex flex-wrap gap-1">
          {def.designations.map((d) => (
            <span key={d} className="mono border border-zinc-300 px-1.5 text-[10px] leading-[16px] text-zinc-600">
              {d}
            </span>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-px border border-[var(--line)] bg-[var(--line)]">
          {[
            ["Масса", result ? fmtMass(result.mass) : "—"],
            ["Объём", result ? `${(result.volume / 1000).toFixed(result.volume > 1e5 ? 1 : 2)} см³` : "—"],
          ].map(([k, v]) => (
            <div key={k} className="bg-white px-2 py-1.5">
              <div className="label !text-[9px]">{k}</div>
              <div className="mono truncate text-[12px] text-zinc-900">{v}</div>
            </div>
          ))}
          <div className="col-span-2 bg-white px-2 py-1.5">
            <div className="label !text-[9px]">Габарит, мм</div>
            <div className="mono truncate text-[12px] text-zinc-900">{size ? size.map((v) => v.toFixed(v >= 100 ? 1 : 2)).join(" × ") : "—"}</div>
          </div>
        </div>
      </div>

      {/* вкладки */}
      <div className="flex border-b border-[var(--line)]">
        {tabs.map(([k, l]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={cn("flex-1 border-b-2 py-2 text-[10px] uppercase tracking-[0.14em] transition-colors", tab === k ? "border-zinc-900 font-semibold text-zinc-900" : "border-transparent text-zinc-500 hover:text-zinc-800")}
          >
            {l}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {tab === "params" && (
          <div>
            <div className="mb-2 text-[11px] leading-4 text-zinc-500">{def.description}</div>
            {resolved.params.map((p) => (
              <ParamRow key={p.key} info={p} onValue={onValue} />
            ))}
            {resolved.slots.length > 0 && (
              <>
                <div className="label mb-1 mt-4 border-t border-[var(--line)] pt-3">Материалы</div>
                {resolved.slots.map((s) => (
                  <div key={s.key} className="grid grid-cols-[104px_1fr] items-center gap-2 py-1.5">
                    <label className="text-[11px] leading-[14px] text-zinc-600">{s.label}</label>
                    <select className="h-7 w-full border border-[var(--line)] bg-white px-1.5 text-[12px]" value={s.value} onChange={(e) => onSlot(s.key, e.target.value)}>
                      {s.options.map((o) => (
                        <option key={o} value={o}>
                          {cat.materials[o]?.name ?? o}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
                <div className="mono mt-1 text-[10px] text-zinc-400">
                  {resolved.slots.map((s) => `${s.key}: ρ = ${cat.materials[s.value]?.density} кг/м³`).join(" · ")}
                </div>
              </>
            )}
          </div>
        )}

        {tab === "dims" && (
          <div>
            <table className="w-full border-collapse text-[11.5px]">
              <tbody>
                {resolved.show.map((r, i) => (
                  <tr key={i} className="border-b border-zinc-200">
                    <td className="py-1.5 pr-2 text-zinc-600">{r.label}</td>
                    <td className="mono py-1.5 text-right text-zinc-900">
                      {r.value}
                      {r.unit ? <span className="ml-1 text-zinc-400">{r.unit}</span> : null}
                    </td>
                  </tr>
                ))}
                {size && (
                  <tr className="border-b border-zinc-200">
                    <td className="py-1.5 pr-2 text-zinc-600">Габарит (X×Y×Z)</td>
                    <td className="mono py-1.5 text-right text-zinc-900">
                      {size.map((v) => v.toFixed(2)).join(" × ")}
                      <span className="ml-1 text-zinc-400">мм</span>
                    </td>
                  </tr>
                )}
                {result && (
                  <tr className="border-b border-zinc-200">
                    <td className="py-1.5 pr-2 text-zinc-600">Масса (по объёму сетки)</td>
                    <td className="mono py-1.5 text-right text-zinc-900">{result.mass.toFixed(3)} г</td>
                  </tr>
                )}
              </tbody>
            </table>
            <p className="mt-3 text-[10px] leading-4 text-zinc-400">
              Значения подставляются из таблиц стандарта (catalog/tables/*.json) и формул детали. Масса — объём триангулированной сетки × плотность материала.
            </p>
          </div>
        )}

        {tab === "bom" && (
          <div>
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
        )}

        {tab === "json" && (
          <div>
            <div className="label mb-1">catalog/parts/{def.id}.json</div>
            <pre className="mono max-h-none whitespace-pre-wrap break-words border border-[var(--line)] bg-[var(--paper)] p-2 text-[10px] leading-[14px] text-zinc-700">{getPartJson(def)}</pre>
            <p className="mt-2 text-[10px] leading-4 text-zinc-400">
              Деталь целиком описывается данными: параметры, таблица стандарта, формулы и дерево геометрии (revolve · extrude · loft · thread · булевы операции · паттерны). Для новой детали достаточно добавить JSON.
            </p>
          </div>
        )}
      </div>

      {/* экспорт */}
      <div className="border-t border-[var(--line)] p-3">
        <div className="label mb-2">Экспорт модели</div>
        <div className="grid grid-cols-4 gap-1.5">
          {[
            ["stl", "STL"],
            ["obj", "OBJ"],
            ["glb", "GLB"],
            ["json", "JSON"],
          ].map(([k, l]) => (
            <button key={k} className="btn mono" disabled={!result || !!exporting} onClick={() => run(k)}>
              {exporting === k ? "…" : l}
            </button>
          ))}
        </div>
        <div className="mt-2 text-[10px] leading-4 text-zinc-400">Триангулированная сетка, мм, ось Z вверх. GLB — PBR-материалы, м, Y вверх. Формат B-rep (STEP) не поддерживается.</div>
      </div>
    </aside>
  );
}
