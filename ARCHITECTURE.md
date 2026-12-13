# Архитектура PARTGEN

**PARTGEN** построен по принципу односторонней слоистой архитектуры (DAG) с максимальной модульностью (см. [`AGENTS.md`](./AGENTS.md)).

## Диаграмма слоёв

```
src/catalog/          (Data: JSON деталей, таблиц стандартов, материалов, списков)
      │
      ▼
src/engine/           (Core: чистые вычисления, 2D-контуры, 3D-примитивы, резьба, CSG)
      │
      ├───────────────┐
      ▼               ▼
src/viewer/       src/export/        (Adapters: Three.js сцена и экспорт STL/OBJ/GLB/JSON)
      │               │
      └───────┬───────┘
              ▼
      src/ui/ + src/App.tsx          (UI: React-компоненты и состояние приложения)
```

## Поток данных
1. **Загрузка каталога (`src/catalog/index.ts`):** `buildCatalog` собирает все JSON-файлы, разрешает наследование `extends` и собирает таблицы стандартов без изменения глобального контекста выражений.
2. **Разрешение параметров (`resolve` в `src/engine/build.ts`):** подставляет значения из таблиц, вычисляет формулы `derive` через `src/engine/expr.ts`, формирует `designation` и таблицу `show`.
3. **Построение геометрии (`buildEntry` в `src/engine/build.ts`):** вычисляет дерево узлов (`revolve`, `extrude`, `loft`, `thread`, `union`/`subtract`/`intersect`, `pattern`), возвращает `BuildResult` (меши, объём, массу, габарит, предупреждения).
4. **Быстрое обновление материалов (`src/engine/recolor.ts`):** при смене только материала без зависимости геометрии от `mat_<slot>` обновляет материалы и массу без перестройки мешей.
5. **Рендеринг и экспорт:** `src/viewer/stage.ts` отображает `BuildResult` в WebGL; `src/export/exporters.ts` сериализует его в STL, OBJ+MTL (ZIP), GLB или JSON.

## Надёжность границ
- `src/catalog/validate.ts` проверяет пользовательское разрешённое определение перед применением.
- `src/engine/buildKey.ts` идентифицирует входы; UI разрешает экспорт только результата с совпадающим ключом.
- `src/engine/workerClient.ts` управляет отменой и тайм-аутом; отмена завершает Worker целиком.
- `src/engine/validateBuild.ts` содержит чистую диагностику для строгого прогона каталога.
- Ограничения и известные дефекты: [docs/RELIABILITY.md](docs/RELIABILITY.md).

## Булево ядро и переносимая топология
- `src/engine/boolean/types.ts` — data-only порт `BooleanKernel`, согласованный с proto-3.
- `src/engine/boolean/manifold.ts` — WASM-адаптер; `createManifoldKernel()` асинхронен,
  `buildEntry(def, catalog, values, slots, quality, kernel)` остаётся синхронным.
  Без ядра разрешены только деревья без булевых операций.
- `src/engine/boolean/browser.ts` — загрузка локально встроенного WASM для Worker/fallback.
- `src/engine/topology/` — независимый аудит, ограниченная переиндексация и JSON-fixtures.
- CSG не возвращает исходное тело при ошибке; каждый результат повторно проверяется.
- `scripts/catalogCases.ts` — общий детерминированный набор конфигураций для качеств;
  `test-all.ts` сохраняет `parts.lab.geometry-report/v1` по `--json=...`.


## Контексты выражений и владение ресурсами
- `expr.ts`: data-only `ExpressionContext` + scoped `createEvaluator({ tables })`.
  Один общий compile-кэш не захватывает каталоги. `Resolved.scope` остаётся сериализуемым.
  Evaluator явно проходит через `build.ts` и `path2d.ts`, включая вложенные contours/transforms.
- `viewer/render.ts`: слабый кэш **CPU** render data; `geometryOf()` возвращает новую
  caller-owned геометрию, которую нужно освободить.
- `viewer/resources/GeometryStore.ts`: владелец геометрии текущей модели одного Stage;
  body/cap/instances заимствуют её, при recolor идентичные MeshData сохраняются.
- `viewer/resources/MaterialLib.ts`: владелец материалов/клонов/срезов/процедурных текстур
  одного Stage (подход proto-3). Текстуры не принадлежат отдельному материалу/клону.
- `viewer/studio.ts`: возвращает caller-owned PMREM render target, очищает временную сцену.
- `viewer/resources/dispose.ts`: очистка исключительно собственных статических scene assets;
  borrowed model resources сюда не передаются. `Stage.dispose()` завершает весь lifecycle.
- Регрессии: `context.test.ts`, `resources.test.ts`, production `test-browser.mjs`.
  Проверенные SHA и отличия реализаций: [docs/UNIFICATION.md](docs/UNIFICATION.md).


## Адаптивный UI
- `ui/layout/useMediaQuery.ts`: общий с proto-3 breakpoint 1024 CSS px.
- `ui/layout/Drawer.tsx`: desktop column или компактная overlay-панель; App хранит
  mobile panel отдельно от persisted desktop preferences.
- `ui/layout/Modal.tsx`: native dialog, focus/Tab, Escape/backdrop; используется также справкой.
- `ui/layout/responsive.css`: `dvh`/safe areas, перенос toolbar и touch-цели; layout без фиксированной высоты header.
- `viewer/cameraFit.ts`: чистый aspect-aware framing по меньшей стороне viewport,
  применяется perspective/ortho и resize без пересоздания сцены.
- `scripts/browser/responsive.mjs`: production Chromium, несколько ширин, focus,
  touch-события, mobile export и проверка framing. Это не физические устройства/Safari.


## Паспорт стандартов
- `engine/passport.ts`: data-only типы `StandardRef`, `Checked`, `PartPassport`.
- `schemas/part-passport.schema.json`: точная копия общего контракта proto-3,
  draft 2020-12. Геометрический формат не унифицирован этим файлом.
- `catalog/passport.ts`: Ajv2020, семантические проверки, консервативная миграция legacy
  `designations` и чистый metadata audit. `catalog/validate.ts` использует его в sandbox.
- `buildCatalog` не наследует паспорт, checked и notes между разными id; явные
  значения ребёнка заменяют их целиком, без слияния полей checked с базой.
- `ui/inspector/PassportSummary.tsx`: ссылки, область применимости, заявленная сверка.
  `exporters.toJSON` добавляет `passport`, сохраняя прежний массив строк `standards`.
- `scripts/audit-passports.ts`: offline CLI, сырой каталог + filename/id, JSON-отчёт;
  `verify` объединяет типы/тесты/audit/build. Browser и geometry sweep остаются отдельными.


## Политика сглаживания
- `engine/mesh.ts`, `DEFAULT_CREASE_DEG = 28`: отделяет торец от обработанной фаски 30°,
  сохраняя сглаживание круглых поверхностей. Тот же default выбран в proto-3.
- `viewer/render.ts` и OBJ/GLB используют общий render-data путь; изменение нормалей
  не должно менять authoritative `MeshData.pos/idx`, позиции, UV, массу или объём.
- Проверки: `engine/__tests__/renderNormals.test.ts`, `scripts/browser/shading.mjs`;
  измерения и пределы этого эвристического порога — `docs/SHADING.md`.


## Слой покрытий и portable PBR
- `viewer/finish/physicalMaterial.ts` — общий factory для viewer и GLB: цвет, roughness,
  clearcoat, sheen, iridescence. Без DOM/текстур/custom shader; один источник базовых значений.
- `viewer/finish/surfaceShader.ts` — отдельный viewport coating adapter на local-mm
  координатах с fwidth fade. Не зависит от UV и не придумывает process tags.
- `MaterialDef.micro` — legacy string или общий с proto-3 data-only набор параметров;
  `MaterialLib` восстанавливает hook на highlight clone, владеет legacy textures.
- `studio.ts` — soft additive PMREM scene в Z-up, per-viewer target ownership сохранено.
- Процедурное зерно не входит в GLB; унификация — PBR+coating subset, не весь process renderer.
  Источники, ограничения, тесты: [docs/MATERIALS.md](docs/MATERIALS.md).


## Процессы поверхностей (следующий этап)
- `engine/surface/process.ts` — стабильные коды proto-3; `assign.ts` — явные local-normal rules без догадок «revolve = turned».
- `MeshData.surface` — optional Uint8 на треугольник; render `surface` — Float32 на угол. Compact/filter/merge/transform/Worker переносят метки явно.
- `boolean/surfaceMesh.ts` — discrete faceID provenance; tagged path не вызывает asOriginal, plain path прежний. Отличие от vertex-property подхода proto-3 объяснено регрессией копланарного union.
- `finish/processLooks.ts` — visual table, cover ослабляет process layer. Viewport anisotropy branch не экспортируется как глобальная anisotropy=1.
- Поддерживаемый mapping направлений — каноническая ось Z тела, не feature-local frames произвольных вложенных инструментов. Источник, layout и ограничения: [docs/PROCESSES.md](docs/PROCESSES.md).
