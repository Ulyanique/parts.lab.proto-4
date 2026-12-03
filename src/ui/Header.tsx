import type { Quality } from "../engine/build";
import type { Lang } from "../utils/storage";
import { cn } from "../utils/cn";

interface Props {
  quality: Quality;
  lang: Lang;
  showLeft: boolean;
  showRight: boolean;
  onQuality: (q: Quality) => void;
  onLang: (l: Lang) => void;
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onHelp: () => void;
}

const QUALITIES: [Quality, string, string][] = [
  ["draft", "Черновик", "Draft"],
  ["standard", "Стандарт", "Standard"],
  ["fine", "Высокое", "Fine"],
];

export default function Header({ quality, lang, showLeft, showRight, onQuality, onLang, onToggleLeft, onToggleRight, onHelp }: Props) {
  const isEn = lang === "en";
  return (
    <header className="flex items-center justify-between border-b border-[var(--line)] bg-white px-4">
      <div className="flex items-center gap-3">
        <button type="button" className="btn !h-6 !px-2" data-on={showLeft} onClick={onToggleLeft} title={isEn ? "Toggle catalog" : "Показать/скрыть каталог"}>
          {isEn ? "Catalog" : "Каталог"}
        </button>
        <span className="mono text-[12px] font-bold tracking-[0.28em]">PARTGEN</span>
        <span className="label hidden md:inline">
          {isEn ? "Parametric 3D parts generator · ISO · DIN · GOST" : "Параметрический генератор деталей · ISO · DIN · ГОСТ"}
        </span>
      </div>
      <div className="flex items-center gap-3">
        <span className="label hidden sm:inline">{isEn ? "Mesh quality" : "Качество сетки"}</span>
        <div className="flex">
          {QUALITIES.map(([q, ru, en]) => (
            <button key={q} data-on={quality === q} className={cn("btn !h-6", q !== "draft" && "-ml-px")} onClick={() => onQuality(q)}>
              {isEn ? en : ru}
            </button>
          ))}
        </div>
        <button type="button" className="btn !h-6 !px-2" data-on={showRight} onClick={onToggleRight} title={isEn ? "Toggle inspector" : "Показать/скрыть инспектор"}>
          {isEn ? "Inspector" : "Инспектор"}
        </button>
        <button
          type="button"
          className="btn mono !h-6 !px-2"
          onClick={() => onLang(isEn ? "ru" : "en")}
          title={isEn ? "Switch language to Russian" : "Переключить язык на английский"}
        >
          {isEn ? "EN" : "RU"}
        </button>
        <button type="button" className="btn mono !h-6 !px-2" onClick={onHelp} title={isEn ? "Shortcuts & help (?)" : "Горячие клавиши и справка (?)"}>
          ?
        </button>
      </div>
    </header>
  );
}
