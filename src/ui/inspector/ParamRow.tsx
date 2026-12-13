import { useEffect, useState } from "react";
import { ParamInfo } from "../../engine/build";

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
        <input
          type="range"
          aria-label={info.label}
          min={info.min}
          max={info.max}
          step={info.step || 0.01}
          value={info.value}
          onChange={(e) => onCommit(+e.target.value)}
        />
      )}
      <input
        type="number"
        aria-label={info.label}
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

export default function ParamRow({ info, onValue }: { info: ParamInfo; onValue: (k: string, v: any) => void }) {
  if (info.hidden) return null;
  return (
    <div className="grid grid-cols-[104px_minmax(0,1fr)] items-center gap-2 py-1.5">
      <label className="text-[11px] leading-[14px] text-zinc-600">
        {info.label}
        {info.unit ? <span className="text-zinc-400">, {info.unit}</span> : null}
      </label>
      {info.type === "select" ? (
        <select
          aria-label={info.label}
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
            aria-label={info.label}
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
