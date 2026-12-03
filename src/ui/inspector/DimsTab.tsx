import { BuildResult, Resolved } from "../../engine/build";

interface Props {
  resolved: Resolved;
  result: BuildResult | null;
  size: number[] | null;
}

export default function DimsTab({ resolved, result, size }: Props) {
  return (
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
  );
}
