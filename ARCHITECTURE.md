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
1. **Загрузка каталога (`src/catalog/index.ts`):** `buildCatalog` собирает все JSON-файлы, разрешает наследование `extends` и регистрирует таблицы стандартов.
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
