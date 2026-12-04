import Modal from "./layout/Modal";

interface Props {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS: [string, string][] = [
  ["1 / R", "Изометрический вид (ISO)"],
  ["2 / 3 / 4", "Вид спереди / сверху / справа"],
  ["O", "Переключить Перспектива / Ортография"],
  ["B", "Показать / скрыть габаритный бокс"],
  ["W", "Показать / скрыть сетку (Wireframe)"],
  ["X", "Включить / выключить разрез"],
  ["/", "Перейти к поиску по каталогу"],
  ["?", "Показать / скрыть эту справку"],
  ["Esc", "Закрыть справку"],
];

export default function HelpModal({ open, onClose }: Props) {
  return (
    <Modal open={open} label="Горячие клавиши" className="help-modal" onClose={onClose}>
        <div className="mb-3 flex items-center justify-between border-b border-[var(--line)] pb-2">
          <div className="mono text-[12px] font-bold tracking-[0.18em]">ГОРЯЧИЕ КЛАВИШИ</div>
          <button type="button" className="btn !h-6 !px-2" aria-label="Закрыть справку" onClick={onClose}>
            ×
          </button>
        </div>
        <table className="w-full border-collapse text-[11.5px]">
          <tbody>
            {SHORTCUTS.map(([key, desc]) => (
              <tr key={key} className="border-b border-zinc-200 last:border-b-0">
                <td className="mono py-1.5 pr-3 font-semibold text-zinc-900">{key}</td>
                <td className="py-1.5 text-zinc-600">{desc}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-[10.5px] leading-4 text-zinc-400">
          Сенсорный экран: один палец — вращение, два — масштаб и сдвиг.
          Клик по осям X / Y / Z в левом нижнем углу широкого вьюпорта выравнивает камеру по выбранной оси. Скрытие компонентов во вкладке «Состав» также фильтрует экспорт.
        </p>
    </Modal>
  );
}
