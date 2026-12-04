# Changelog

Все заметные изменения проекта документируются в этом файле в формате [Keep a Changelog](https://keepachangelog.com/ru/1.1.0/).

## [Unreleased]

### Added
- Первый runtime-мост LABS mat.lab → parts.lab: реальный matgen preset и два exported procmat JSON, explicit dialect import/file/paste, постоянные PBR-каналы с loss diagnostics и обязательным подтверждением. Visual-only override текущей детали, без изменения массы/плотности/паспорта; procedural graphs/textures не исполняются и не запекаются.
- Проверка actual-source fixtures в standards:check, 28 новых unit/negative tests и production browser сценарий material bridge/GLB/source round-trip/compact drawer. LABS-003 — experimenting, профиль lab.appearance.bridge/1 — partial.
- Закреплено название **LABS**, назначение для широкого круга будущих проектов и постоянное правило развития в AGENTS.md. Добавлен LABS.md с циклом обратной связи, подключаемыми domain-профилями и шестью начальными идеями/экспериментами; schema IDs, форматы и runtime не меняются.
- Candidate LABS Ecosystem Standard 0.1.0 для parts-1…4 + mat-1…2 на основе сверки STANDARD 1.3 proto-3: единицы/версии, data/material/UI/UX контракты, manifest профилей с evidence и план миграции без ложной общей совместимости.
- `lab.material/1` JSON Schema и offline API: точный round-trip 21 native материала, явные matgen/procmat dialect IDs, opaque graph archive без исполнения или конвертации.
- Portable light/dark semantic tokens, детерминированный CSS, подключение в текущий light UI; общие compact/touch/focus метрики и CSS reduced-motion (не полноценная dark theme/WCAG сертификация).
- `standards:check` в verify, 47 новых contract/token tests и production browser computed-token/reduced-motion checks. Всего 301 тест / 35 suites; реальный импорт графов и перенос в соседние репозитории остаются planned.
- Явные surface process rules для десяти деталей с учётом extends; общие с proto-3 коды 0…12, per-triangle metadata через Worker/merge/CSG и независимый процессный shader поверх покрытия.
- 24 surface-регрессии и 3 shader process checks; production GPU-проверка 12 процессов, cover attenuation и семи изделий (`docs/PROCESSES.md`).
- Процедурный слой покрытий и мягкая Z-up студия по proto-3 `76e188d`: зерно в мм, фильтрация по масштабу, тонкая плёнка жёлтого цинка. Без имитации технологических процессов на всех гранях.
- 31 material/studio regression, GPU-проверки всех 21 материалов (highlight/clipping), UI recolor и реального GLB. Область переноса: `docs/MATERIALS.md`.
- 20 регрессий shading (M3/M10/M30, три качества), production GPU normal checks и close-up скриншоты болта/гайки.
- Общий с proto-3 JSON Schema паспорта, стандарты с отношениями, notes и явный статус отсутствующей сверки для 26 записей.
- Offline `npm run audit`, строгий `--require-checked`, JSON metadata report и общий вход `npm run verify`.
- Аддитивный `passport` в JSON-экспорте; legacy string `standards` сохранён.
- Адаптивные Drawer-панели по подходу proto-3, общий native Modal с focus/Tab/Escape/backdrop.
- Production Chromium responsive-сценарий 320–2560 px, landscape, touch rotation/pinch и mobile STL.
- Регрессии изоляции каталогов и владения ресурсами; браузерные GPU plateau / Stage teardown/remount.
- Сверка proto-1…4 с зафиксированными SHA и планом совместимости (`docs/UNIFICATION.md`).
- Переносимые fixtures топологии, межкачественные регрессии и отчёт `parts.lab.geometry-report/v1`.
- Runtime-валидация JSON-песочницы (Ajv), проверка ссылок и ограничения размера/глубины данных.
- Ограничения выражений, `range`, повторений геометрии и резьбы.
- Браузерные регрессионные проверки production Worker и актуальности скачанного STL на `@sparticuz/chromium`.
- Документированные ограничения и текущий долг геометрии в `docs/RELIABILITY.md`.

### Fixed
- Appearance update сохраняет Stage/renderer/геометрию и меняет только definitions; async GLB freshness учитывает display catalog, не выдаёт устаревший вид при неизменном BuildResult.
- Vitest scope ограничен src/: ignored snapshots соседних репозиториев больше не учитываются как локальные conformance tests.
- «Веер» PBR-бликов на торцах ISO 4017/4032: crease 32° смешивал нормали плоскости и фаски 30°. Согласован порог 28° с proto-3; геометрия/материалы не менялись.
- Паспорт и checked не наследуются между разными деталями и не сливаются с базовой отметкой при extends.
- JSON-редактор проверяет паспорт, один основной стандарт, дубликаты и календарную дату; legacy labels мигрируют без ложной эквивалентности.
- Узкие экраны больше не сжимаются фиксированными колонками; toolbar переносится, touch-цели от 44 px.
- Портретное кадрирование и resize учитывают меньшую сторону viewport, без пересоздания renderer.
- Favorites доступны без hover; desktop preferences не сбрасываются мобильными панелями.
- Удалён глобальный tableResolver: явный ExpressionContext не даёт каталогам влиять друг на друга.
- GPU-геометрия освобождается при смене модели; recolor сохраняет общие сетки, разные viewer изолированы.
- Явный lifecycle материалов/текстур, PMREM target/студии, теней и статической сцены; идемпотентный teardown.
- Восстановление модели и настроек при пересоздании Stage, очистка debug-ссылки при unmount.
- Общий индексный шов резьбы и схлопнувшиеся торцевые кольца внутренней резьбы.
- Закрытая CSG-геометрия на `manifold-3d` по порту из proto-3; ограниченная очистка Float32-результата и независимый повторный аудит.
- 551 конфигурация `draft` и 39 межкачественных регрессий проходят строгие проверки, включая нулевые площади и ориентацию.
- Заблокирован экспорт устаревшей модели и BOM/PNG после изменения входных данных или ошибки построения.
- Добавлены отмена и тайм-аут Worker, очистка ожидающих запросов и обработка ошибок обмена.
- Диагностика каталога больше не игнорирует открытые/неманифолдные рёбра и влияет на код завершения.

### Changed
- Визуальные параметры материалов согласованы с proto-3 с сохранением ID/марок/плотностей. Viewer и GLB используют единый portable PBR factory; убран viewer-only roughness ×1.12. Процедурное зерно в GLB не запекается.
- `test:catalog` — строгий режим; `test:catalog:report` — явно обозначенная диагностика.
  Исходный baseline давал 229 конфигураций с диагностикой из 551; после исправлений — 0.
- Удалены `three-bvh-csg`, `three-mesh-bvh` и устаревший repair T-стыков; CSG-ошибки больше не подменяются исходным телом.
- CI-шаблон сохраняет JSON-отчёты и проверяет межкачественные регрессии; ручная активация по-прежнему обязательна.

## [0.1.0] — 2026-12-03

### Added
- `AGENTS.md`: универсальный переиспользуемый стандарт максимальной модульности кода (MMS) и политика обновления workflows (`.github/workflows-updates/`).
- Документация и стандарты репозитория: `ARCHITECTURE.md`, `CONTRIBUTING.md`, `SECURITY.md`, `README.md`, `.gitignore`, `.editorconfig`, `.prettierrc`, `.github/workflows-updates/ci.yml`, `.github/ISSUE_TEMPLATE/` (`bug-report.md`, `new-part.md`).
- `src/engine/recolor.ts`: мгновенное обновление материалов и пересчёт массы без перестройки геометрии (CSG / резьбы).
- `src/export/filter.ts`: экспорт моделей с учётом видимости компонентов во вкладке «Состав» (BOM).
- `src/utils/urlState.ts`, `src/utils/format.ts`, `src/utils/search.ts`: чистые утилиты глубоких ссылок, форматирования и поиска.
- `src/ui/inspector/JsonTab.tsx`: интерактивная песочница JSON для редактирования и прототипирования деталей прямо в браузере.
- Поддержка `toggle`-параметров, кнопки «Сброс» и «Ссылка», горячие клавиши 3D-вьюпорта (`1–4`, `R`, `W`, `X`), очистка поиска и сворачиваемые боковые панели.
- Полный набор автоматических тестов на базе **Vitest** (14 файлов, 39 тестов): `expr`, `mesh`, `path2d`, `solids`, `thread`, `build`, `recolor`, `catalog`, `render`, `exporters`, `filter`, `urlState`, `format`, `search`, `cn`.

### Changed
- Модульная декомпозиция UI: выделены `Header.tsx`, `ViewportToolbar.tsx`, `ParamRow.tsx`, `BomTab.tsx`, `DimsTab.tsx`, `ExportBar.tsx`, `JsonTab.tsx`.
- Оптимизирована загрузка каталога в `src/catalog/index.ts` (убрано дублирование `?raw`-импортов в single-file бандле).
- `vite.config.ts`: добавлена поддержка `server.host` и `server.allowedHosts` для dev preview.

## LABS distributed documentation exchange · 2026-12-03

- Reused existing `arena.ai/LABS`; imported eleven shared documents without discarding
  proto-1 provenance. Added distributed-canon/conflict protocol, separate participant
  adoption registry and proto-4 practice/tool evidence, including Sparticuz installation.
- Published three additions and merged links into existing Drive EXCHANGE by ID;
  all fourteen local/Drive byte snapshots matched remotely re-read checksums.
- Added offline `labs:check` receipt guard to standards:check. It detects local snapshot
  drift, not live Drive freshness. Other repositories/adoption remain separate work.
- Documentation ESM browser smoke executed with packaged Chromium 158.0.8127.0.

## LABS sync planner and real three-way reconciliation · 2026-12-03

- Added pure read-only `labs:plan`: base/local/remote classification, review-only
  upload/download/convergence, conflicts, missing files, metadata and untracked files.
  Rejects incomplete listings, wrong folders/parents, duplicate IDs/paths and unsafe
  document paths; no network/credentials/write/apply operation.
- Added explicit pending SHA256/reason support in offline `labs:check`, preserving
  original ancestor hashes. Added separately counted Node contract/CLI tests to verify.
- First real use detected incoming mat.proto-2 docs and a concurrent proto-3 participant
  edit. Preserved that report while correcting malformed historical source SHAs;
  imported further reviewed updates, IDEAS and cage-audit note. Seventeen document
  byte snapshots matched observed Drive checksums; no whole-ecosystem adoption claim.
- Published SYNC-TOOL.md to Drive and updated PARTICIPANTS by existing ID after re-read.
  Normative standards/ unification remains explicit debt, not silent replacement of
  local schemas/tokens. Imported neighbor test results remain self-reports.
- Validation: `npm run verify` PASS (329 application tests/36 suites + 31 standalone
  sync tests); full production `npm run test:browser` PASS, fresh mobile bridge
  screenshot reviewed; local Markdown links and `git diff --check` PASS.
