import { useRef, useState, useEffect } from "react";
import { inspectAppearance, type AppearanceBridge } from "../../interop/appearanceBridge";
import type { RawDialect } from "../../interop/graphBoundary";
import { download } from "../../export/exporters";
import plastic from "../../../standards/fixtures/material-bridge/matgen-plastic.json";
import bubble from "../../../standards/fixtures/material-bridge/procmat-bubble.json";
import carpaint from "../../../standards/fixtures/material-bridge/procmat-carpaint.json";

interface Props {
  targets: { id: string; name: string }[];
  active?: { materialId: string; bridge: AppearanceBridge };
  onApply: (materialId: string, bridge: AppearanceBridge) => void;
  onClear: () => void;
  disabled: boolean;
}
const samples = [plastic, bubble, carpaint];

/** Явная граница импорта: сначала диагностика потерь, затем согласие и применение. */
export default function MaterialBridge({ targets, active, onApply, onClear, disabled }: Props) {
  const [text, setText] = useState("");
  const [sample, setSample] = useState("");
  const [format, setFormat] = useState<"envelope" | RawDialect>("envelope");
  const [target, setTarget] = useState("");
  const [checked, setChecked] = useState<AppearanceBridge | null>(null);
  const [error, setError] = useState("");
  const [accepted, setAccepted] = useState(false);
  const sequence = useRef(0);
  useEffect(() => () => { sequence.current++; }, []);
  const materialId = targets.some((t) => t.id === target) ? target : targets[0]?.id ?? "";
  useEffect(() => { setAccepted(false); }, [materialId]);
  const change = (value: string, sampleId = "") => { sequence.current++; setSample(sampleId); setText(value); setChecked(null); setAccepted(false); setError(""); };
  return (
    <details className="mt-3 border-t border-[var(--line)] pt-2" data-testid="material-bridge">
      <summary className="cursor-pointer text-[11px] font-semibold">LABS · Внешний вид из mat.lab</summary>
      <p className="my-2 text-[11px] text-zinc-600">Экспериментальный частичный PBR, не замена инженерного материала. Графы не исполняются. Для исходного JSON лаборатории выберите диалект явно; одинаковый procmat/1 неоднозначен.</p>
      {active && <div role="status" className="my-2 text-[11px] text-amber-800">Применён частичный вид: {active.bridge.source.name} → {active.materialId}. Только сессия, не ссылка/JSON детали.
        <button type="button" className="btn mt-1 w-full" onClick={onClear}>Убрать внешний вид LABS</button>
      </div>}
      <label className="block text-[11px]">Реальный пример источника
        <select aria-label="Пример mat.lab" className="my-1 w-full border border-[var(--line)] p-1" value={sample} onChange={(e) => { if (e.target.value) { setFormat("envelope"); change(JSON.stringify(samples[Number(e.target.value)], null, 2), e.target.value); } }}>
          <option value="">Выберите пример</option>
          {samples.map((s, i) => <option key={s.id} value={i}>{s.source.project}: {s.name}</option>)}
        </select>
      </label>
      <label className="block text-[11px]">Формат JSON
        <select aria-label="Формат материала LABS" className="my-1 w-full border border-[var(--line)] p-1" value={format} onChange={(e) => { sequence.current++; setFormat(e.target.value as typeof format); setChecked(null); setAccepted(false); setError(""); }}>
          <option value="envelope">LABS envelope · lab.material/1</option>
          <option value="matgen/graph">mat.lab.proto-1 · native matgen</option>
          <option value="procmat/graph">mat.lab.proto-2 · native procmat</option>
        </select>
      </label>
      <label className="block text-[11px]">Или JSON-файл (до 500 KB)
        <input aria-label="Файл материала LABS" type="file" accept=".json,application/json" className="my-1 block max-w-full text-[11px]" onChange={async (e) => {
          const file = e.target.files?.[0]; e.target.value = "";
          if (!file) return;
          const token = ++sequence.current; setChecked(null); setAccepted(false); setError("");
          try {
            if (file.size > 500000) throw new Error("Файл превышает 500 KB");
            const value = await file.text(); if (token === sequence.current) change(value);
          } catch (e) { if (token === sequence.current) setError((e as Error).message); }
        }} />
      </label>
      <label className="block text-[11px]">JSON материала LABS
        <textarea aria-label="JSON материала LABS" value={text} maxLength={500000} rows={5} className="mono my-1 w-full border border-[var(--line)] p-1 text-[10px]" onChange={(e) => change(e.target.value)} />
      </label>
      <button type="button" className="btn w-full" disabled={!text.trim()} onClick={() => {
        setAccepted(false); setChecked(null); setError("");
        try { setChecked(inspectAppearance(text, format === "envelope" ? undefined : format)); } catch (e) { setError((e as Error).message); }
      }}>Проверить материал LABS</button>
      {error && <p role="alert" className="my-2 break-words text-[11px] text-red-700">{error}</p>}
      {checked && <div className="my-2 break-words text-[11px]" data-testid="bridge-report">
        <p className="font-semibold">{checked.source.name} · partial</p>
        <p className="mono text-[10px]">{checked.source.native!.dialect} · {checked.source.source.project}@{checked.source.source.revision ?? "revision не указан"}</p>
        <p className="mt-1">Постоянные значения к переносу:</p>
        <pre className="mono whitespace-pre-wrap text-[10px]">{JSON.stringify(checked.patch, null, 2)}</pre>
        <ul className="my-2 list-disc pl-4 text-amber-800">{checked.diagnostics.map((d) => <li key={`${d.code}:${d.path}`}>{d.path}: {d.message}</li>)}</ul>
        <label className="block">Базовый материал (все тела с этим ID)
          <select aria-label="Базовый материал LABS" value={materialId} className="my-1 w-full border border-[var(--line)] p-1" onChange={(e) => { setTarget(e.target.value); setAccepted(false); }}>
            {targets.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.id})</option>)}
          </select>
        </label>
        <label className="my-2 flex items-center gap-2"><input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />Принимаю потери и частичный вид</label>
        <button type="button" className="btn w-full" disabled={!accepted || !materialId || disabled} onClick={() => onApply(materialId, checked)}>Применить внешний вид LABS</button>
        <button type="button" className="btn mt-1 w-full" onClick={() => download(new Blob([JSON.stringify(checked.source, null, 2)], { type: "application/json" }), `labs-${checked.source.id}.json`)}>Скачать исходный envelope LABS</button>
      </div>}
    </details>
  );
}
