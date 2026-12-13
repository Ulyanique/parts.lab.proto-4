import { useState } from "react";
import BoltPairEvidence from "./BoltPairEvidence";
import { proposeExplicitBoltHash } from "../../interop/boltRecovery";
import { resolve, type Catalog, type PartDef, type Resolved } from "../../engine/build";
import { boltPair, boltPairIssues, boltPairLinks, inspectPeerBoltLink } from "../../interop/boltPair";

interface Props {
  def: PartDef;
  resolved: Resolved;
  catalog: Catalog;
  custom: boolean;
  appearance: boolean;
  disabled: boolean;
  onApply: () => void;
}

/** Deliberately one preset: explicit native projections and a reviewed, confirmed import. */
export default function BoltPairExchange({ def, resolved, catalog, custom, appearance, disabled, onApply }: Props) {
  const [text, setText] = useState("");
  const [checked, setChecked] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [message, setMessage] = useState("");
  const [proposal, setProposal] = useState<string | null>(null);
  const issues = boltPairIssues(def, resolved, catalog, custom, appearance);
  const targetIssues = boltPairIssues(def, resolve(def, catalog, boltPair.local.values, boltPair.local.slots), catalog, custom, appearance);
  const change = (value: string) => { setText(value); setChecked(false); setAccepted(false); setMessage(""); setProposal(null); };
  const copy = async () => {
    try { await navigator.clipboard.writeText(boltPairLinks.peer); setMessage("Скопирован hash для proto-3. Замените им hash в адресе открытого proto-3."); }
    catch { setMessage("Буфер недоступен: выделите и скопируйте hash из поля выше."); }
  };
  return (
    <details className="mt-3 border-t border-[var(--line)] pt-2" data-testid="bolt-pair">
      <summary className="cursor-pointer text-[11px] font-semibold">LABS · Один болт в proto-3 и proto-4</summary>
      <p className="my-2 text-[11px] text-zinc-600">Проверенный пример: ISO 4017, M10×40, правая резьба, сталь с белым цинком. Только эта конфигурация; не весь каталог.</p>
      <p className="my-2 text-[11px]">Явное соответствие: zinc ↔ zinc_clear, ρ = 7850 кг/м³. Это не подтверждение марки стали, прочности 8.8 или одинаковой массы/геометрии.</p>
      <BoltPairEvidence />
      {issues.length > 0 ? <div className="my-2 text-[11px] text-amber-800" data-testid="bolt-pair-issues">Текущая конфигурация не подходит для экспорта:
        <ul className="list-disc pl-4">{issues.map(issue => <li key={issue}>{issue}</li>)}</ul>
      </div> : <>
        <label className="block text-[11px]">Hash для proto-3
          <textarea aria-label="Hash болта для proto-3" readOnly rows={3} value={boltPairLinks.peer} className="mono my-1 w-full border border-[var(--line)] p-1 text-[10px]" />
        </label>
        <label className="block text-[11px]">Тот же пример для proto-4
          <textarea aria-label="Hash болта для proto-4" readOnly rows={3} value={boltPairLinks.local} className="mono my-1 w-full border border-[var(--line)] p-1 text-[10px]" />
        </label>
        <button type="button" className="btn my-1 w-full" disabled={disabled} onClick={copy}>Копировать hash для proto-3</button>
      </>}
      <p className="my-2 text-[11px] text-zinc-600">Обратный перенос proto-3 → proto-4 — только после проверки. Обычный reader не переводит finish=zinc в наш material slot. Нужны явные size=M10, l=40, grade=8.8, finish=zinc: сокращённая ссылка зависит от defaults и не принимается.</p>
      <button type="button" className="btn my-1 w-full" onClick={() => change(boltPairLinks.peer)}>Подставить проверенный пример proto-3</button>
      <label className="block text-[11px]">Ссылка proto-3
        <textarea aria-label="Ссылка болта proto-3" rows={3} maxLength={16384} value={text} onChange={e => change(e.target.value)} className="mono my-1 w-full border border-[var(--line)] p-1 text-[10px]" />
      </label>
      <button type="button" className="btn my-1 w-full" onClick={() => {
        setChecked(false); setAccepted(false); setProposal(null);
        try { inspectPeerBoltLink(text); setChecked(true); setMessage("Ссылка проверена. Будут заменены параметры и основной материал текущего болта."); }
        catch (error) { setMessage((error as Error).message); setProposal(proposeExplicitBoltHash(text)); }
      }}>Проверить ссылку болта</button>
      {proposal && <div className="my-2 text-[11px]" data-testid="bolt-pair-recovery">
        <p>Только если вы выбираете проверенный пример 8.8 / zinc: добавьте эти значения явно. Это не подтверждение настроек исходного proto-3.</p>
        <button type="button" className="btn my-1 w-full" disabled={disabled} onClick={() => {
          change(proposal);
          setMessage("Подготовлен явный hash примера: grade=8.8, finish=zinc. Модель не изменена. Проверьте ссылку заново и подтвердите замену.");
        }}>Подготовить явный hash (8.8 / zinc)</button>
      </div>}
      {checked && <div data-testid="bolt-pair-report" className="my-2 text-[11px]">
        <p>Результат: std=ISO, size=M10, l=40 мм, hand=1; main=zinc_clear; ρ=7850 кг/м³.</p>
        <p>Ссылка не передаёт JSON-правки, внешний appearance, камеру, качество и скрытые тела. Геометрия и масса рассчитываются местным движком.</p>
        {targetIssues.length > 0 && <p className="text-amber-800">Применение заблокировано: {targetIssues.join(" ")}</p>}
        <label className="my-2 flex min-h-11 items-center gap-2"><input type="checkbox" checked={accepted} onChange={e => setAccepted(e.target.checked)} />Принимаю замену параметров и материала болта</label>
      </div>}
      <button type="button" className="btn my-1 w-full" disabled={disabled || !checked || !accepted || targetIssues.length > 0} onClick={() => {
        // Revalidate untrusted text at the action boundary too.
        try { inspectPeerBoltLink(text); onApply(); setMessage("Пример применён; дождитесь местной генерации."); }
        catch (error) { setChecked(false); setAccepted(false); setMessage((error as Error).message); }
      }}>Применить конфигурацию болта LABS</button>
      {message && <p role="status" className="my-2 text-[11px]">{message}</p>}
      <p className="my-2 text-[10px] text-zinc-500">Production UI и CPU replay закреплены на proto-3 fe773e6. Проверен один пример, не весь каталог и не независимое внедрение. Адреса из текста не загружаются.</p>
    </details>
  );
}
