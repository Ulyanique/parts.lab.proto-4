import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { catalog } from "./catalog";
import { BuildResult, PartDef, Quality, resolve } from "./engine/build";
import { appearanceCatalog, type AppearanceBridge } from "./interop/appearanceBridge";
import { reapplyMaterials } from "./engine/recolor";
import { buildKey, isBuildCurrent } from "./engine/buildKey";
import { buildInWorker } from "./engine/workerClient";
import type { StageOptions } from "./viewer/stage";
import Header from "./ui/Header";
import HelpModal from "./ui/HelpModal";
import Sidebar from "./ui/Sidebar";
import Viewport from "./ui/Viewport";
import Inspector from "./ui/Inspector";
import { cn } from "./utils/cn";
import Drawer from "./ui/layout/Drawer";
import { COMPACT_LAYOUT, useMediaQuery } from "./ui/layout/useMediaQuery";
import { buildShareUrl } from "./utils/urlState";
import { readPartLink } from "./interop/partLink";
import { boltPairLinks } from "./interop/boltPair";
import { Lang, loadPrefs, savePrefs } from "./utils/storage";

const EMPTY: Record<string, any> = {};
const EMPTY_S: Record<string, string> = {};

export default function App() {
  const initial = useMemo(() => readPartLink(location, catalog)
    ?? { partId: "iso4017", values: {}, slots: {} }, []);
  const initialPrefs = useMemo(() => loadPrefs(), []);
  const [selected, setSelected] = useState(initial.partId);
  const [values, setValues] = useState<Record<string, Record<string, any>>>(initial.values);
  const [slots, setSlots] = useState<Record<string, Record<string, string>>>(initial.slots);
  const [quality, setQuality] = useState<Quality>(initialPrefs.quality);
  const [opts, setOpts] = useState<StageOptions>({ wire: false, section: "off", sectionPos: 0, explode: 0 });
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [hover, setHover] = useState<string | null>(null);
  const [built, setBuilt] = useState<{ result: BuildResult; key: string } | null>(null);
  const result = built?.result ?? null;
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showLeft, setShowLeft] = useState(initialPrefs.showLeft);
  const [showRight, setShowRight] = useState(initialPrefs.showRight);
  const [lang, setLang] = useState<Lang>(initialPrefs.lang);
  const [favorites, setFavorites] = useState<Set<string>>(() => new Set(initialPrefs.favorites));
  const [showHelp, setShowHelp] = useState(false);
  const compact = useMediaQuery(COMPACT_LAYOUT);
  const [mobilePanel, setMobilePanel] = useState<"catalog" | "inspector" | null>(null);
  useEffect(() => setMobilePanel(null), [compact]);
  const leftOpen = compact ? mobilePanel === "catalog" : showLeft;
  const rightOpen = compact ? mobilePanel === "inspector" : showRight;
  const [customDefs, setCustomDefs] = useState<Record<string, PartDef>>({});

  useEffect(() => {
    savePrefs({ quality, showLeft, showRight, lang, favorites: [...favorites] });
  }, [quality, showLeft, showRight, lang, favorites]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "?" && showHelp) { setShowHelp(false); return; }
      if (e.target instanceof Element && e.target.closest("dialog[open]")) return;
      if (compact && e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setMobilePanel("catalog");
      }
      if (e.key === "?") setShowHelp((v) => !v);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [compact, showHelp]);

  const baseDef = catalog.parts[selected] ?? catalog.parts["iso4017"];
  const def = customDefs[baseDef.id] ?? baseDef;
  const isCustomJson = Boolean(customDefs[baseDef.id]);
  const [looks, setLooks] = useState<Record<string, { materialId: string; bridge: AppearanceBridge }>>({});
  const look = looks[def.id];
  const displayCatalog = useMemo(() => look ? appearanceCatalog(catalog, look.materialId, look.bridge) : catalog, [look]);
  const clearLook = () => setLooks((prev) => { const next = { ...prev }; delete next[def.id]; return next; });
  const vals = values[def.id] ?? EMPTY;
  const sl = slots[def.id] ?? EMPTY_S;
  const resolved = useMemo(() => resolve(def, catalog, vals, sl), [def, vals, sl]);

  useEffect(() => {
    document.title = resolved.designation ? `${resolved.designation} — PARTGEN` : "PARTGEN";
  }, [resolved.designation]);

  const geomKey = useMemo(
    () => `${def.id}|${quality}|${JSON.stringify(vals)}|${isCustomJson ? JSON.stringify(def) : ""}`,
    [def, quality, vals, isCustomJson],
  );
  const currentKey = useMemo(() => buildKey(def, vals, sl, quality), [def, vals, sl, quality]);
  const canExport = isBuildCurrent(built?.key, currentKey, error ?? resolved.error);
  const lastGeomKey = useRef("");
  const lastResult = useRef<BuildResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    if (lastResult.current && lastGeomKey.current === geomKey) {
      const fast = reapplyMaterials(lastResult.current, def, catalog, vals, sl);
      if (fast) {
        lastResult.current = fast;
        setBuilt({ result: fast, key: currentKey });
        setError(null);
        setBusy(false);
        return;
      }
    }

    setBusy(true);
    const t = setTimeout(() => {
      buildInWorker(def, vals, sl, quality, { signal: controller.signal })
        .then((r) => {
          if (!cancelled) {
            lastGeomKey.current = geomKey;
            lastResult.current = r;
            setBuilt({ result: r, key: currentKey });
            setError(null);
          }
        })
        .catch((e) => {
          if (!cancelled) {
            console.error(e);
            setError((e as Error).message);
          }
        })
        .finally(() => {
          if (!cancelled) setBusy(false);
        });
    }, 60);
    return () => {
      cancelled = true;
      controller.abort();
      clearTimeout(t);
    };
  }, [def, vals, sl, quality, geomKey, currentKey]);

  const select = useCallback((id: string) => {
    setSelected(id);
    setHidden(new Set());
    setHover(null);
    setOpts((o) => ({ ...o, explode: 0 }));
    history.replaceState(null, "", buildShareUrl(location.href, id, {}, {}));
  }, []);

  // Live links replace only their target part's form state; other parts remain in memory.
  // No automatic URL rewrite: reading a neighbor/legacy link is not a writer migration.
  useEffect(() => {
    const openLink = () => {
      const link = readPartLink(location, catalog);
      if (!link) return;
      setSelected(link.partId);
      setValues(prev => ({ ...prev, [link.partId]: link.values[link.partId] ?? {} }));
      setSlots(prev => ({ ...prev, [link.partId]: link.slots[link.partId] ?? {} }));
      setLooks(prev => { const next = { ...prev }; delete next[link.partId]; return next; });
      setHidden(new Set());
      setHover(null);
      setOpts(prev => ({ ...prev, explode: 0 }));
    };
    window.addEventListener("hashchange", openLink);
    window.addEventListener("popstate", openLink);
    return () => {
      window.removeEventListener("hashchange", openLink);
      window.removeEventListener("popstate", openLink);
    };
  }, []);

  const onValue = useCallback(
    (k: string, v: any) => setValues((s) => ({ ...s, [def.id]: { ...(s[def.id] ?? {}), [k]: v } })),
    [def.id],
  );
  const onSlot = useCallback(
    (k: string, v: string) => setSlots((s) => ({ ...s, [def.id]: { ...(s[def.id] ?? {}), [k]: v } })),
    [def.id],
  );
  const onReset = useCallback(() => {
    setLooks((prev) => { const next = { ...prev }; delete next[def.id]; return next; });
    setValues((s) => {
      const next = { ...s };
      delete next[def.id];
      return next;
    });
    setSlots((s) => {
      const next = { ...s };
      delete next[def.id];
      return next;
    });
    history.replaceState(null, "", buildShareUrl(location.href, def.id, {}, {}));
  }, [def.id]);

  const onApplyJson = useCallback(
    (next: PartDef) => setCustomDefs((d) => ({ ...d, [baseDef.id]: next })),
    [baseDef.id],
  );
  const onResetJson = useCallback(() => {
    setCustomDefs((d) => {
      const next = { ...d };
      delete next[baseDef.id];
      return next;
    });
  }, [baseDef.id]);

  const onCopyLink = useCallback(async () => {
    const shareUrl = buildShareUrl(location.href, def.id, resolved.values, resolved.slotVals);
    history.replaceState(null, "", shareUrl);
    try {
      await navigator.clipboard.writeText(shareUrl);
      return true;
    } catch {
      return false;
    }
  }, [def.id, resolved.values, resolved.slotVals]);

  const onToggle = useCallback(
    (g: string) =>
      setHidden((h) => {
        const n = new Set(h);
        if (n.has(g)) n.delete(g);
        else n.add(g);
        return n;
      }),
    [],
  );
  const onShowAll = useCallback(() => setHidden(new Set()), []);
  const onToggleFavorite = useCallback((id: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const hasCustomParams = Object.keys(vals).length > 0 || Object.keys(sl).length > 0 || Boolean(look);
  const gridCols =
    !compact && showLeft && showRight
      ? "grid-cols-[264px_minmax(0,1fr)_328px]"
      : !compact && showLeft
        ? "grid-cols-[264px_minmax(0,1fr)]"
        : !compact && showRight
          ? "grid-cols-[minmax(0,1fr)_328px]"
          : "grid-cols-[minmax(0,1fr)]";

  return (
    <div className="app-shell grid grid-rows-[auto_minmax(0,1fr)]">
      <Header
        quality={quality}
        lang={lang}
        showLeft={leftOpen}
        showRight={rightOpen}
        onQuality={setQuality}
        onLang={setLang}
        onToggleLeft={() => compact ? setMobilePanel((v) => v === "catalog" ? null : "catalog") : setShowLeft((v) => !v)}
        onToggleRight={() => compact ? setMobilePanel((v) => v === "inspector" ? null : "inspector") : setShowRight((v) => !v)}
        onHelp={() => setShowHelp(true)}
      />
      <main className={cn("grid min-h-0", gridCols)}>
        <Drawer side="left" compact={compact} open={leftOpen} title={lang === "en" ? "Catalog" : "Каталог"}
          closeLabel={lang === "en" ? "Close catalog" : "Закрыть каталог"} onClose={() => setMobilePanel(null)}>
          <Sidebar
            cat={catalog}
            selected={def.id}
            lang={lang}
            favorites={favorites}
            onSelect={(id) => { select(id); setMobilePanel(null); }}
            onToggleFavorite={onToggleFavorite}
          />
        </Drawer>
        <Viewport
          appearanceLabel={look?.bridge.source.name}
          cat={displayCatalog}
          result={result}
          designation={resolved.designation}
          title={def.name[lang] || def.name.ru}
          isAssembly={def.kind === "assembly"}
          opts={opts}
          hidden={hidden}
          hover={hover}
          busy={busy || (!canExport && !error && !resolved.error)}
          stale={Boolean(result) && !canExport}
          error={error ?? resolved.error ?? null}
          onOpts={setOpts}
        />
        <Drawer side="right" compact={compact} open={rightOpen} title={lang === "en" ? "Inspector" : "Инспектор"}
          closeLabel={lang === "en" ? "Close inspector" : "Закрыть инспектор"} onClose={() => setMobilePanel(null)}>
          <Inspector
            cat={displayCatalog}
            appearance={look}
            onAppearance={(materialId, bridge) => setLooks((prev) => ({ ...prev, [def.id]: { materialId, bridge } }))}
            onClearAppearance={clearLook}
            def={def}
            resolved={resolved}
            result={result}
            hidden={hidden}
            canExport={canExport}
            hasCustomParams={hasCustomParams}
            isCustomJson={isCustomJson}
            onValue={onValue}
            onSlot={onSlot}
            onReset={onReset}
            onApplyJson={onApplyJson}
            onResetJson={onResetJson}
            onApplyBoltPair={() => {
              const link = readPartLink({ hash: boltPairLinks.local, search: "" }, catalog);
              if (!link || isCustomJson || look) return;
              setValues(prev => ({ ...prev, [link.partId]: link.values[link.partId] ?? {} }));
              setSlots(prev => ({ ...prev, [link.partId]: link.slots[link.partId] ?? {} }));
              setHidden(new Set()); setHover(null);
              setOpts(prev => ({ ...prev, explode: 0 }));
              history.replaceState(null, "", `${location.pathname}${boltPairLinks.local}`);
            }}
            onCopyLink={onCopyLink}
            onToggle={onToggle}
            onShowAll={onShowAll}
            onHover={setHover}
          />
        </Drawer>
      </main>
      <HelpModal open={showHelp} onClose={() => setShowHelp(false)} />
    </div>
  );
}
