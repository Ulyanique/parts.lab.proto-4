import { useEffect, useState } from "react";
import { PartDef } from "../../engine/build";
import { getPartJson } from "../../catalog";

interface Props {
  def: PartDef;
  isCustomJson: boolean;
  onApplyJson: (next: PartDef) => void;
  onResetJson: () => void;
}

export default function JsonTab({ def, isCustomJson, onApplyJson, onResetJson }: Props) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(() => getPartJson(def));
  const [parseError, setParseError] = useState<string | null>(null);

  useEffect(() => {
    setText(isCustomJson ? JSON.stringify(def, null, 2) : getPartJson(def));
    setEditing(false);
    setParseError(null);
  }, [def, isCustomJson]);

  const apply = () => {
    try {
      const parsed = JSON.parse(text) as PartDef;
      if (!parsed || typeof parsed !== "object" || !parsed.id) {
        setParseError("JSON должен содержать объект детали с полем id.");
        return;
      }
      setParseError(null);
      onApplyJson(parsed);
      setEditing(false);
    } catch (e) {
      setParseError((e as Error).message);
    }
  };

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="label">catalog/parts/{def.id}.json</div>
        <div className="flex items-center gap-1">
          {isCustomJson && (
            <button type="button" className="btn !h-5 !px-1.5 !text-[10px]" onClick={onResetJson}>
              Сбросить
            </button>
          )}
          {editing ? (
            <>
              <button type="button" className="btn !h-5 !px-1.5 !text-[10px]" onClick={() => setEditing(false)}>
                Отмена
              </button>
              <button type="button" className="btn !h-5 !px-1.5 !text-[10px]" data-on="true" onClick={apply}>
                Применить
              </button>
            </>
          ) : (
            <button type="button" className="btn !h-5 !px-1.5 !text-[10px]" onClick={() => setEditing(true)}>
              Редактировать
            </button>
          )}
        </div>
      </div>

      {parseError && (
        <div className="mb-2 border border-red-600 bg-red-50 px-2 py-1 text-[10.5px] text-red-800">{parseError}</div>
      )}

      {editing ? (
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
          className="mono h-[360px] w-full resize-y border border-[var(--line)] bg-white p-2 text-[10px] leading-[14px] text-zinc-800"
        />
      ) : (
        <pre className="mono max-h-none whitespace-pre-wrap break-words border border-[var(--line)] bg-[var(--paper)] p-2 text-[10px] leading-[14px] text-zinc-700">
          {text}
        </pre>
      )}

      <p className="mt-2 text-[10px] leading-4 text-zinc-400">
        Деталь целиком описывается данными: параметры, таблица стандарта, формулы и дерево геометрии. Редактируйте JSON прямо здесь для быстрого прототипирования.
      </p>
    </div>
  );
}
