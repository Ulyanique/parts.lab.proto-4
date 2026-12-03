import { useState } from "react";
import { BuildResult, Catalog, PartDef, Resolved } from "../engine/build";
import { getPartJson } from "../catalog";
import { cn } from "../utils/cn";
import ParamRow from "./inspector/ParamRow";
import BomTab from "./inspector/BomTab";
import DimsTab from "./inspector/DimsTab";
import ExportBar from "./inspector/ExportBar";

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
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const ok = await onCopyLink();
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };

  const bb = result?.bbox;
  const size = bb ? bb.max.map((v, i) => v - bb.min[i]) : null;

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
            className={cn(
              "flex-1 border-b-2 py-2 text-[10px] uppercase tracking-[0.14em] transition-colors",
              tab === k ? "border-zinc-900 font-semibold text-zinc-900" : "border-transparent text-zinc-500 hover:text-zinc-800",
            )}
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

        {tab === "dims" && <DimsTab resolved={resolved} result={result} size={size} />}

        {tab === "bom" && <BomTab cat={cat} result={result} hidden={hidden} fmtMass={fmtMass} onToggle={onToggle} onHover={onHover} />}

        {tab === "json" && (
          <div>
            <div className="label mb-1">catalog/parts/{def.id}.json</div>
            <pre className="mono max-h-none whitespace-pre-wrap break-words border border-[var(--line)] bg-[var(--paper)] p-2 text-[10px] leading-[14px] text-zinc-700">
              {getPartJson(def)}
            </pre>
            <p className="mt-2 text-[10px] leading-4 text-zinc-400">
              Деталь целиком описывается данными: параметры, таблица стандарта, формулы и дерево геометрии (revolve · extrude · loft · thread · булевы операции · паттерны). Для новой детали достаточно добавить JSON.
            </p>
          </div>
        )}
      </div>

      <ExportBar cat={cat} def={def} result={result} />
    </aside>
  );
}
