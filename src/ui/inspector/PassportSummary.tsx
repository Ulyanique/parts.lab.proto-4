import type { PartDef } from "../../engine/build";

/** Keep reference/verification semantics visible: a schema pass is not certification. */
export default function PassportSummary({ def }: { def: PartDef }) {
  const standards = def.standards ?? [];
  return (
    <section aria-label="Паспорт стандартов" className="mt-2 text-[10px] leading-4">
      <div className="flex flex-wrap gap-1">
        {standards.map((ref) => (
          <span key={ref.code} title={[ref.rel === "осн." ? "Основная каталожная ссылка" : ref.rel === "=" ? "Заявленная идентичная ссылка" : "Близкая / связанная ссылка, не идентичность", ref.note].filter(Boolean).join(": ")}
            className="mono border border-zinc-300 px-1.5 text-zinc-600">
            {ref.rel === "≈" ? "≈ " : ref.rel === "=" ? "= " : ""}{ref.code}
          </span>
        ))}
      </div>
      <div className={def.checked ? "mt-1 text-zinc-600" : "mt-1 text-amber-800"}>
        {def.checked ? `Заявлена сверка: ${def.checked.date} · ${def.checked.source}` : "Не сверено с изданием стандарта"}
      </div>
      <div className="text-zinc-500">Основная ссылка и аналоги не подтверждают нормативную точность модели.</div>
      {standards.length > 0 ? (
        <details className="mt-1">
          <summary className="cursor-pointer text-zinc-600">Источники и ограничения</summary>
          <ul className="list-disc space-y-1 pl-4 text-zinc-500">
            {standards.map((ref) => <li key={ref.code}>{ref.code} ({ref.rel}): {ref.note ?? "Связь перенесена из каталожного обозначения, не подтверждена сверкой издания."}</li>)}
            {def.notes?.map((note, index) => <li key={index}>{note}</li>)}
            {def.checked?.manual && <li>Область сверки: {def.checked.manual}</li>}
            {Boolean(def.checked?.ignore?.length) && <li>Исключено из сверки: {def.checked!.ignore!.join(", ")}</li>}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
