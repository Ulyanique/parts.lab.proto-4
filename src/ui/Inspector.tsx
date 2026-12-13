import { useState } from "react";
import { BuildResult, Catalog, PartDef, Resolved } from "../engine/build";
import { cn } from "../utils/cn";
import { fmtDimensions, fmtMass, fmtVolume } from "../utils/format";
import PassportSummary from "./inspector/PassportSummary";
import ParamRow from "./inspector/ParamRow";
import BomTab from "./inspector/BomTab";
import DimsTab from "./inspector/DimsTab";
import ExportBar from "./inspector/ExportBar";
import MaterialBridge from "./inspector/MaterialBridge";
import type { AppearanceBridge } from "../interop/appearanceBridge";
import JsonTab from "./inspector/JsonTab";
import BoltPairExchange from "./inspector/BoltPairExchange";

interface Props {
  cat: Catalog;
  appearance?: { materialId: string; bridge: AppearanceBridge };
  onAppearance: (materialId: string, bridge: AppearanceBridge) => void;
  onClearAppearance: () => void;
  def: PartDef;
  resolved: Resolved;
  result: BuildResult | null;
  hidden: Set<string>;
  canExport: boolean;
  hasCustomParams: boolean;
  isCustomJson: boolean;
  onValue: (key: string, v: any) => void;
  onSlot: (key: string, v: string) => void;
  onReset: () => void;
  onApplyJson: (next: PartDef) => void;
  onResetJson: () => void;
  onCopyLink: () => Promise<boolean>;
  onApplyBoltPair: () => void;
  onToggle: (group: string) => void;
  onShowAll: () => void;
  onHover: (group: string | null) => void;
}

export default function Inspector({
  cat,
  appearance,
  onAppearance,
  onClearAppearance,
  def,
  resolved,
  result,
  hidden,
  canExport,
  hasCustomParams,
  isCustomJson,
  onValue,
  onSlot,
  onReset,
  onApplyJson,
  onResetJson,
  onCopyLink,
  onApplyBoltPair,
  onToggle,
  onShowAll,
  onHover,
}: Props) {
  const [tab, setTab] = useState<"params" | "dims" | "bom" | "json">("params");
  const [copied, setCopied] = useState(false);
  const [copiedDesig, setCopiedDesig] = useState(false);

  const handleCopy = async () => {
    const ok = await onCopyLink();
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };

  const handleCopyDesig = async () => {
    try {
      await navigator.clipboard.writeText(resolved.designation);
      setCopiedDesig(true);
      setTimeout(() => setCopiedDesig(false), 1400);
    } catch {
      // ignore clipboard errors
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
    <aside aria-label="Параметры и экспорт" className="inspector-panel flex h-full min-h-0 flex-col border-l border-[var(--line)] bg-white">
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
        <button
          type="button"
          onClick={handleCopyDesig}
          title="Нажмите, чтобы скопировать обозначение"
          className="mono group flex w-full items-baseline justify-between gap-2 text-left text-[13px] font-semibold leading-[18px] text-zinc-900 hover:text-zinc-700"
        >
          <span>{resolved.designation}</span>
          <span className="shrink-0 text-[10px] font-normal text-zinc-400 group-hover:text-zinc-700">
            {copiedDesig ? "✓" : "⧉"}
          </span>
        </button>
        <PassportSummary def={def} />
        <div className="mt-3 grid grid-cols-2 gap-px border border-[var(--line)] bg-[var(--line)]">
          {[
            ["Масса", result ? fmtMass(result.mass) : "—"],
            ["Объём", result ? fmtVolume(result.volume) : "—"],
          ].map(([k, v]) => (
            <div key={k} className="bg-white px-2 py-1.5">
              <div className="label !text-[9px]">{k}</div>
              <div className="mono truncate text-[12px] text-zinc-900">{v}</div>
            </div>
          ))}
          <div className="col-span-2 bg-white px-2 py-1.5">
            <div className="label !text-[9px]">Габарит, мм</div>
            <div className="mono truncate text-[12px] text-zinc-900">{size ? fmtDimensions(size) : "—"}</div>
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
                    <select aria-label={s.label} className="h-7 w-full border border-[var(--line)] bg-white px-1.5 text-[12px]" value={s.value} onChange={(e) => onSlot(s.key, e.target.value)}>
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
            {def.id === "iso4017" && <BoltPairExchange key={`bolt-pair:${def.id}`} def={def} resolved={resolved} catalog={cat}
              custom={isCustomJson} appearance={Boolean(appearance)} disabled={!canExport} onApply={onApplyBoltPair} />}
            <MaterialBridge key={def.id} targets={[...new Set(result?.instances.flatMap((i) => i.part.bodies.map((b) => b.material)) ?? [])].map((id) => ({ id, name: cat.materials[id]?.name ?? id }))}
              active={appearance} onApply={onAppearance} onClear={onClearAppearance} disabled={!canExport} />
          </div>
        )}

        {tab === "dims" && <DimsTab resolved={resolved} result={result} size={size} />}

        {tab === "bom" && (
          <BomTab canExport={canExport} cat={cat} result={result} hidden={hidden} fmtMass={fmtMass} onToggle={onToggle} onShowAll={onShowAll} onHover={onHover} />
        )}

        {tab === "json" && (
          <JsonTab def={def} isCustomJson={isCustomJson} onApplyJson={onApplyJson} onResetJson={onResetJson} />
        )}
      </div>

      <ExportBar hasAppearance={Boolean(appearance)} canExport={canExport} cat={cat} def={def} result={result} hidden={hidden} />
    </aside>
  );
}
