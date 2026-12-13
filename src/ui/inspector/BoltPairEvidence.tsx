import observations from "../../interop/boltObservations.json";

const mass = (value: number) => value.toLocaleString("ru-RU", { minimumFractionDigits: 3, maximumFractionDigits: 3 });

/** Small historical snapshot, not live mass or a bundle of full source-bound audit reports. */
export default function BoltPairEvidence() {
  return <details className="my-2 border border-[var(--line)] p-2 text-[11px]" data-testid="bolt-pair-evidence">
    <summary className="cursor-pointer font-semibold">Что проверено и почему масса отличается</summary>
    <p className="my-2">Для одного примера совпали пять размеров: d=10; P=1,5; l=40; s=16; k=6,4 мм и плотность 7850 кг/м³. Ссылки проверены в двух production UI и исходных CPU-движках.</p>
    <table className="my-2 w-full table-fixed border-collapse text-left">
      <caption className="mb-1 text-left text-zinc-600">Наблюдения закреплённого примера — не текущий расчёт</caption>
      <thead><tr><th scope="col" className="w-2/3 py-1">Приложение / качество</th><th scope="col" className="py-1 text-right">Масса, г</th></tr></thead>
      <tbody>{observations.measurements.map(row => <tr key={row.id} className="border-t border-[var(--line)]">
        <th scope="row" className="py-1 pr-1 font-normal">{row.label}</th><td className="py-1 text-right tabular-nums">{mass(row.massG)}</td>
      </tr>)}</tbody>
    </table>
    <p className="my-2">Одинаковая плотность не означает одинаковую массу. Повышение качества не устраняет разницу: отличаются профиль и радиусы резьбы, переход под головкой, фаски и сеточный расчёт. Их вклад разобран в диагностических опытах.</p>
    <p className="my-2 text-amber-800">Не подтверждены равенство геометрии, марка стали, прочность 8.8 и точность по нормативному изданию. Диагностические гибриды не применяются к вашей детали.</p>
    <p className="my-2 break-words text-[10px] text-zinc-500">Proto-3: snapshot {observations.peerRevision.slice(0, 7)}; proto-4: сохранённые draft/fine observations. Это проверка здесь, не независимое внедрение соседом и не visual parity.</p>
  </details>;
}
