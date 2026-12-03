import type { Quality } from "../engine/build";
import { cn } from "../utils/cn";

interface Props {
  quality: Quality;
  showLeft: boolean;
  showRight: boolean;
  onQuality: (q: Quality) => void;
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onHelp: () => void;
}

const QUALITIES: [Quality, string][] = [
  ["draft", "Черновик"],
  ["standard", "Стандарт"],
  ["fine", "Высокое"],
];

export default function Header({ quality, showLeft, showRight, onQuality, onToggleLeft, onToggleRight, onHelp }: Props) {
  return (
    <header className="flex items-center justify-between border-b border-[var(--line)] bg-white px-4">
      <div className="flex items-center gap-3">
        <button type="button" className="btn !h-6 !px-2" data-on={showLeft} onClick={onToggleLeft} title="Показать/скрыть каталог">
          Каталог
        </button>
        <span className="mono text-[12px] font-bold tracking-[0.28em]">PARTGEN</span>
        <span className="label hidden md:inline">Параметрический генератор деталей · ISO · DIN · ГОСТ</span>
      </div>
      <div className="flex items-center gap-3">
        <span className="label hidden sm:inline">Качество сетки</span>
        <div className="flex">
          {QUALITIES.map(([q, l]) => (
            <button key={q} data-on={quality === q} className={cn("btn !h-6", q !== "draft" && "-ml-px")} onClick={() => onQuality(q)}>
              {l}
            </button>
          ))}
        </div>
        <button type="button" className="btn !h-6 !px-2" data-on={showRight} onClick={onToggleRight} title="Показать/скрыть инспектор">
          Инспектор
        </button>
        <button type="button" className="btn mono !h-6 !px-2" onClick={onHelp} title="Горячие клавиши и справка (?)">
          ?
        </button>
      </div>
    </header>
  );
}
