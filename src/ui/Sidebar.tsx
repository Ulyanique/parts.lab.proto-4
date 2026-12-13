import { useEffect, useMemo, useRef, useState } from "react";
import { Catalog } from "../engine/build";
import { cn } from "../utils/cn";
import { matchesPart } from "../utils/search";
import type { Lang } from "../utils/storage";

interface Props {
  cat: Catalog;
  selected: string;
  lang: Lang;
  favorites: Set<string>;
  onSelect: (id: string) => void;
  onToggleFavorite: (id: string) => void;
}

export default function Sidebar({ cat, selected, lang, favorites, onSelect, onToggleFavorite }: Props) {
  const [q, setQ] = useState("");
  const [onlyFav, setOnlyFav] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const parts = useMemo(() => Object.values(cat.parts).filter((p) => !p.hidden), [cat]);
  const total = parts.length;
  const sections = useMemo(
    () =>
      cat.categories
        .map((top) => ({
          top,
          subs: (top.children || [])
            .map((sub) => ({
              sub,
              items: parts.filter((p) => p.category === sub.id && (!onlyFav || favorites.has(p.id)) && matchesPart(p, q)),
            }))
            .filter((s) => s.items.length),
        }))
        .filter((s) => s.subs.length),
    [cat.categories, parts, q, onlyFav, favorites],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target instanceof Element && e.target.closest("dialog[open]")) return;
      if (e.key === "/" && inputRef.current?.checkVisibility()) {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const isEn = lang === "en";

  return (
    <aside aria-label={isEn ? "Parts catalog" : "Каталог деталей"} className="catalog-panel flex h-full min-h-0 flex-col border-r border-[var(--line)] bg-white">
      <div className="flex items-center gap-1.5 border-b border-[var(--line)] p-3">
        <div className="relative flex-1">
          <input
            ref={inputRef}
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                if (q) { e.preventDefault(); setQ(""); }
                else inputRef.current?.blur();
              } else if (e.key === "Enter") {
                e.preventDefault();
                const first = sections[0]?.subs[0]?.items[0];
                if (first) {
                  onSelect(first.id);
                  inputRef.current?.blur();
                }
              }
            }}
            placeholder={isEn ? "Search (/): ISO 4017, DIN 933, 6204…" : "Поиск (/): ISO 4017, DIN 933, 6204…"}
            className="h-8 w-full border border-[var(--line)] bg-white pl-2 pr-7 text-[12px] placeholder:text-zinc-400"
          />
          {q && (
            <button
              type="button"
              aria-label={isEn ? "Clear search" : "Очистить поиск"}
              onClick={() => setQ("")}
              className="search-clear absolute right-1.5 top-1/2 -translate-y-1/2 px-1 text-[13px] leading-none text-zinc-400 hover:text-zinc-900"
            >
              ×
            </button>
          )}
        </div>
        <button
          type="button"
          className="btn !h-8 !px-2 text-[12px]"
          data-on={onlyFav}
          onClick={() => setOnlyFav((v) => !v)}
          aria-label={isEn ? "Show favorites only" : "Показать только избранные"}
          title={isEn ? "Show favorites only" : "Показать только избранные"}
        >
          ★
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {sections.length === 0 ? (
          <div className="p-4 text-center text-[11px] text-zinc-400">
            {onlyFav && !q
              ? isEn
                ? "No favorites yet — click ☆ on any part"
                : "Избранных пока нет — нажмите ☆ на любой детали"
              : isEn
                ? `Nothing found for "${q}"`
                : `Ничего не найдено по запросу «${q}»`}
          </div>
        ) : (
          sections.map(({ top, subs }) => (
            <section key={top.id} className="border-b border-[var(--line)]">
              <h2 className="label bg-[var(--paper)] px-3 py-1.5 font-semibold text-zinc-700">{top.name}</h2>
              {subs.map(({ sub, items }) => (
                <div key={sub.id}>
                  <div className="px-3 pb-1 pt-2 text-[10px] uppercase tracking-[0.12em] text-zinc-400">{sub.name}</div>
                  {items.map((p) => {
                    const on = p.id === selected;
                    const fav = favorites.has(p.id);
                    return (
                      <div
                        key={p.id}
                        className={cn(
                          "group relative flex items-start border-l-2 transition-colors",
                          on ? "border-l-zinc-900 bg-zinc-100" : "border-l-transparent hover:bg-zinc-50",
                        )}
                      >
                        <button onClick={() => onSelect(p.id)} className="min-w-0 flex-1 px-3 py-1.5 text-left">
                          <div className="flex items-center gap-2">
                            <span className="mono text-[12px] font-semibold text-zinc-900">{p.designations[0]}</span>
                            {p.kind === "assembly" && (
                              <span className="border border-zinc-400 px-1 text-[9px] uppercase leading-[13px] tracking-wider text-zinc-600">
                                {isEn ? "asm" : "сборка"}
                              </span>
                            )}
                          </div>
                          <div className="truncate text-[11px] text-zinc-600">{p.name[lang] || p.name.ru}</div>
                          {p.designations.length > 1 && <div className="mono truncate text-[10px] text-zinc-400">{p.designations.slice(1).join(" · ")}</div>}
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(p.id)}
                          aria-label={fav ? (isEn ? "Remove from favorites" : "Убрать из избранного") : isEn ? "Add to favorites" : "В избранное"}
                          title={fav ? (isEn ? "Remove from favorites" : "Убрать из избранного") : isEn ? "Add to favorites" : "В избранное"}
                          className={cn(
                            "favorite-toggle px-2 py-1.5 text-[12px] leading-none transition-opacity",
                            fav ? "text-amber-500 opacity-100" : "text-zinc-300 opacity-0 hover:text-zinc-600 group-hover:opacity-100",
                          )}
                        >
                          {fav ? "★" : "☆"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ))}
            </section>
          ))
        )}
      </div>
      <div className="border-t border-[var(--line)] px-3 py-2 text-[10px] leading-4 text-zinc-500">
        <span className="mono">{total}</span> {isEn ? "parts in catalog · JSON data" : "типов в каталоге · данные — JSON"}
        <br />
        <span className="mono">catalog/parts/*.json</span>
      </div>
    </aside>
  );
}
