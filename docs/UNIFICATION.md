# Унификация parts.lab: сверка 2026-12-03

## Общая спецификация для шести проектов

Новая основа — [STANDARD.md](../STANDARD.md) (candidate 0.1.0),
[UI/UX контракт](../standards/UI_UX.md), [материальный обмен](../standards/MATERIAL_EXCHANGE.md)
и [свежая матрица/план принятия](../standards/ADOPTION.md).
Они расширяют унификацию на mat.lab.proto-1/2 и учитывают STANDARD 1.3 proto-3.
Ниже сохранён исторический обзор; актуальные branch SHA общей сверки — в ADOPTION.
Не путать одинаковые семантические контракты с уже достигнутой совместимостью AST/графов.

## Проверенные источники

Сверены default branch и доступные рабочие ветки всех четырёх репозиториев.
Это снимок состояния, а не утверждение о полной совместимости форматов.

| Проект | Default branch SHA | Рабочая ветка / проверенный SHA |
|---|---|---|
| proto-1 | `5fcae618ef1f795b3e6f10e87a0fa7de20435861` | только `main` |
| proto-2 | `a416590f106155243102c2e1a3381e76b9d3c6b7` | `arena/95313f0c-parts-lab-proto-2`, `cb89be2c61d93027ead00a14eaee37d5469e59e4` |
| proto-3 | `b02eabdf5c37716630a0680c7b6679aac9770d2d` | `arena/cbe7fd77-parts-lab-proto-3`, `a4df05e018c2c1e3169d2cba30a0b03971022cae` |
| proto-4 | `240260ac1cbe803cae8fd6c16ab5e479f1b1a370` | текущий PR #2 поверх `aab7091a495e2f1ee47bd11cc46367e19738da75` |

У proto-2 также проверена ветка `arena/c5ca9585-parts-lab-proto-2` (`13f77ba…`);
между этим SHA и `cb89be2…` менялись только AGENTS и CI-шаблон, геометрический код тот же.
У proto-3 ветка `arena/19e79994-parts-lab-proto-3` (`86e342d…`) содержит переход на
Manifold; `a4df05e…` добавляет межрепозиторные правила и шаблон CI.

## Что действительно унифицировано в proto-4

### Булевы операции — подход proto-3

Источники: `proto-3/src/engine/geometry/boolean/{types,manifold,csg}.ts`.
В proto-4 перенесены:
- `manifold-3d` **3.5.5**, как в проверенном proto-3;
- явный порт `BooleanKernel` с `id` и `subtract/intersect/union(a, bs)`;
- отказ при некорректном операнде/результате вместо возврата исходного тела;
- явное асинхронное создание ядра и передача в синхронный build;
- освобождение всех WASM Manifold-объектов в `finally`.

Адаптер proto-4 принимает существующий `MeshData` (`pos`/`idx`), а proto-3 —
`BufferGeometry`. Это **одинаковая семантика порта, но не бинарно совместимые типы**.
В proto-4 конверсия операндов помещена внутрь `try`, чтобы при ошибке второго
операнда уже созданный первый объект тоже освобождался. Для Float32-границы добавлена
ограниченная очистка и независимый повторный аудит; это улучшение предлагается вернуть в proto-3.

### Переносимая диагностика

Семантика счётчиков согласована с `proto-3/.../topology/audit.ts`:
- `openEdges` — ровно один инцидентный треугольник;
- `nonManifoldEdges` — более двух;
- `degenerate` — повторяющиеся вершины или точная нулевая площадь;
- `invalid` — нечисловые координаты, неправильные индексы/размеры буферов.

Дополнительно отдельно считаются `inconsistentWindingEdges` и `duplicateTriangles`.
Старый направленный счётчик proto-4 смешивал отверстия и ошибки ориентации.

Переносимые файлы без зависимости от React/Three.js:
- `src/engine/topology/audit.ts`: `auditMesh(positions, indices, tolerance = 0)`;
- `src/engine/topology/fixtures.json`: `parts.lab.topology-fixtures/v1`;
- `src/engine/topology/regressions.json`: минимальные конфигурации каталога;
- JSON-отчёт команды `test:catalog`: `parts.lab.geometry-report/v1`.

Для первичной проверки используется **индексная топология без сварки**. Сварка
по сетке — отдельный анализ чувствительности: она может схлопывать реальные малые
грани и не должна ни чинить сетку внутри теста, ни превращать красный тест в зелёный.
Fixtures включают закрытое тело, дыру, перевёрнутую грань, три грани на ребре,
дубликат, коллинеарную грань, ошибочный индекс и реальную тонкую грань.

## Различия, которые нельзя скрывать механическим копированием JSON

| Область | proto-1 | proto-2 | proto-3 | proto-4 |
|---|---|---|---|---|
| Название | `title` | `name` (строка) | `title` | `name.ru/en` |
| Геометрия | `bodies[].tree` | `components[].node`, `op` | `solids`, `children` | `bodies[].solid`, `type`, `components` |
| Таблица | встроенный объект, `tableParam` | встроенный объект | `table`/`rows`, `rowParam` | внешняя таблица `{ref,key}` |
| Плотность | г/см³ | кг/дм³ | кг/м³ | кг/м³ |
| Вычислитель | собственный | собственный | jsep + белый список | собственный ограниченный парсер |

Геометрические координаты — мм; при переносе материалов из proto-1/2 плотность
нужно умножать на 1000. Идентификаторы материалов и деталей тоже различаются.
Ни одна из этих схем сейчас не объявляется общей канонической схемой каталога.

Полезные направления из proto-2: структурированные findings с кодами,
проверки источников стандартов, размерные регрессии (`src/core/audit.ts`,
`src/utils/{threads,iso272,densities}.ts`). Это ориентир следующей итерации,
а не уже выполненная сертификация данных proto-4.

## Что переносить соседним агентам

1. Выполнить fixtures через адаптер своих позиций/индексов и сравнить ожидаемые поля.
2. Согласовать мм, кг/м³ и г на границах; не копировать материал без конверсии плотности.
3. Принять семантику BooleanKernel и ошибки без silent fallback.
4. Перенести исправления шва/схлопнувшихся торцевых колец, если используется такой же генератор резьбы.
5. Проверять production Worker и fallback одинаковым ядром, WASM поставлять локально.
6. Выгружать версии ядра, качество, конфигурации и допуски в структурированный отчёт.

**Другие репозитории в этой сессии не изменялись.** Изменения и инструкции переноса
находятся только в текущей ветке proto-4; полная унификация UI, схем каталога и
нормативных данных остаётся отдельной согласованной миграцией.


## Дополнительная сверка: контексты и GPU lifecycle (2026-12-03)

Повторно просмотрены рабочие ветки, обновившиеся после геометрической итерации:

| Проект | Проверенный SHA | Что использовано / проверено |
|---|---|---|
| proto-1 | `21cf31f914ca9e4fafaa39680e086831cd20f2de` (`arena/2fdef039-parts-lab-proto-1`) | `src/render/Stage.ts`: дедупликация геометрии при clear, освобождение сцены и контекста; `src/engine/expr.ts`: явный scope |
| proto-1 | `f447ac8025c2033a17535a9cf4f66026b0587c64` (`arena/4249e1fa-parts-lab-proto-1`) | Проверено сообщение изменения: сверка каталогов экосистемы; код этой ветки повторно не переносился |
| proto-2 | `dc7eeb00e0c4acd69e005b3c2c152c74bc43cc13` (`arena/95313f0c-parts-lab-proto-2`) | `src/render/engine.ts`: сохранение геометрий, присутствующих в следующей модели; `src/core/expr.ts`: явный scope |
| proto-3 | `10463d0093fe348b9642ef4c90e3bdd26485cfbb` (`arena/cbe7fd77-parts-lab-proto-3`) | `model/ModelStage.ts`, `materials/MaterialLib.ts`: отдельные владельцы геометрии/материалов; `engine/expr/evaluate.ts`: контекст вычисляется явно |

В proto-4 применены общие принципы, а не несовместимые типы соседних проектов:

- **`GeometryStore` на каждый Stage:** один `BufferGeometry` на `MeshData` внутри viewer,
  общий для повторных экземпляров и срезов. При замене сохраняются только сетки следующей
  модели (как в proto-2), остальные явно освобождаются. Два Stage никогда не владеют одним
  GPU-объектом; повторная окраска того же `MeshData` не вызывает dispose/re-upload.
- **`MaterialLib` на каждый Stage:** принцип proto-3; материалы, highlight-клоны, срезы
  и процедурные текстуры имеют общий явный жизненный цикл. Клоны заимствуют текстуры,
  но не освобождают их самостоятельно. Смена определений инвалидирует библиотеку.
- **Environment:** Stage хранит PMREM render target, а не только `.texture`.
  Временные материалы/геометрии студии освобождаются в `finally`, вместе с PMREMGenerator.
  В проверенном `proto-3/environment/createEnvironment.ts` остаётся возврат только texture
  и нет очистки студии — это конкретная рекомендация для обратного переноса.
- **ExpressionContext:** таблицы передаются в `evaluate`/`ev`/`evNum`/`template` явно;
  `createEvaluator({ tables })` связывает только текущий build/resolve. Глобальный
  `setTableResolver` удалён. Общий compile-кэш хранит программы без ссылок на каталог.
  Через paths, вложенные shapes, transforms и assembly передаётся тот же evaluator.
  В отличие от scope с функциями, `Resolved.scope` остаётся data-only и cloneable для Worker.

Переносимый контракт: viewer освобождает только собственные ресурсы; общие CPU-данные
не являются GPU-кэшем; смена/создание каталога B не меняет вычисления каталога A.
Это семантическая унификация, не единый пакет/API для всех четырёх репозиториев.
Другие репозитории в рамках этого PR по-прежнему не изменялись.

Проверки proto-4: **154/154** теста (28 наборов), **551/551 draft** без ошибок,
production Chromium — девять перестроений на одном renderer, стабильные счётчики
`geometries=3`, `textures=6`, два одновременных Stage, dispose/remount, общие cap/body
и однократный dispose геометрии, текстуры, PMREM target и shadow target.
Счётчики — наблюдение Three.js в конкретном тесте, не измерение байтов VRAM и не
доказательство отсутствия любых утечек на всех GPU/браузерах.


## Дополнительная сверка: адаптивность (2026-12-03)

Сверены списки веток proto-1…3. От предыдущего snapshot обновились
`proto-1/arena/4249e1fa-parts-lab-proto-1` →
`cceb9de8fd1668d0620d2497af676b2a96eccb3f` и
`proto-3/arena/cbe7fd77-parts-lab-proto-3` →
`fd2e7d61bcf4f04819a8d52d4704289e9959dd6c`.
Proto-2 рабочая `arena/95313f0c-parts-lab-proto-2` осталась на `dc7eeb00…`.

Прочитаны `proto-3/src/app/ui/layout/Drawer.tsx`, `src/app/App.tsx`, `src/index.css`:
взяты общий breakpoint **1024 px**, семантика `side/open/title/onClose`, desktop columns /
compact overlay, безопасные отступы, Escape и backdrop. Цветовая тема и store proto-3
не переносились. В proto-4 состояние mobile panel отделено от сохранённых desktop flags,
а overlay реализован native modal `dialog` с inert-фоном, возвратом фокуса и циклическим
Tab/Shift+Tab (это рекомендация обратного переноса в проверенный Drawer proto-3).
`proto-1/src/index.css` просмотрен на указанном SHA; готовое drawer-решение оттуда
не переносилось. Просмотр списков веток не означает аудит всего кода каждого проекта.

Дополнительно в proto-4: перенос toolbar, touch-цели >=44 px для compact/coarse,
избранное без hover, общий Modal для справки/панелей, aspect-aware камера в portrait,
сохранение renderer при resize. Реализация разделена на `ui/layout/*` и чистый
`viewer/cameraFit.ts`; переносимые критерии находятся в `scripts/browser/responsive.mjs`.
Варианты 320/390/768/1024/1440/2560 px и короткий landscape проверены production Chromium;
один палец вращает камеру, pinch двумя масштабирует, mobile STL скачивается.
Это не сертификация всех реальных touch-устройств/браузеров, см. RELIABILITY.md.
Другие репозитории не изменялись.


## Обмен: паспорт стандартов (2026-12-03)

Снимки открытых PR #2 и рабочих веток:
- proto-1 `arena/4249e1fa-parts-lab-proto-1`: `b277da417f033c04e212e6cda390fd9d0d29ff2d`;
- proto-2 `arena/95313f0c-parts-lab-proto-2`: `6bb3fab62682a5db04989398415fdb9c9b8498ca`;
- proto-3 `arena/cbe7fd77-parts-lab-proto-3`: `b14984c65607fb1261f8f4837fab74f4a9f092d2`.

В PR proto-3 уже описан обратный перенос fixes proto-4 `076786f` (PMREM/teardown),
`01e0a92` (topology fixtures и cleanup WASM при ошибке). Это сведения автора PR;
проверки соседнего проекта в этой сессии не запускались.

Из proto-3 прочитаны `schemas/part-passport.schema.json`, `catalog/schema/passport.ts`,
`passportJsonSchema.ts`, `catalog/standards.ts`, `catalog/audit.ts`,
`scripts/crosscheck/passport.ts`, раздел 4 STANDARD.md.
Из proto-2 прочитан `core/standard-code.ts` и описание PR с итогами предыдущих итераций.
STANDARD.md целиком не объявлен реализованным: многие требования ещё не проверены.

Применён один совместимый контракт — **точная копия** passport schema proto-3, тот же
`$id`, и data-only `standards[{code,rel,note}], checked, notes` на всех 26 записях.
Сохранены legacy `designations` (поиск/варианты/импорт) и export `standards: string[]`;
общий паспорт экспортируется отдельно как `passport` и остаётся в `definition`.
Ни одной новой отметки checked, никакого автоматического `=`; некодовые названия
серий перенесены в notes. Числовые таблицы, формулы и геометрические определения не менялись.
Ссылки ISO 15/104 внутренних компонентов явно ограничены габаритной серией,
а не объявлены подтверждением внутренней геометрии.

Дополнительные рекомендации обратно соседям:
1. Schema pass сам по себе не проверяет ровно один основной стандарт, дубликаты
   и реальность календарной даты. В proto-4 это отдельные semantic rules + tests.
2. `checked`/паспорт не должны автоматически наследоваться через extends или частично
   сливаться с отметкой базы: отсутствующий source ребёнка не должен браться у родителя.
3. Не превращать предупреждение «нет checked» в ложную сертификацию для зелёного CI.
   Обычный audit и release-oriented `--require-checked` имеют разные exit semantics.
4. Не менять старый JSON `standards: string[]` на объекты без версии/адаптера:
   в proto-4 новый `passport` добавлен аддитивно.

Результаты: `verify` — 176 tests / 30 suites, 26/26 valid passports, 0 checked,
26 warnings; production browser включая invalid passport rejection и mobile details;
551/551 draft, 0 geometry errors. Общий schema digest и ограничения — PASSPORT.md.
Данные соседних каталогов автоматически не исправлялись; остальные репозитории
из этой рабочей ветки не менялись. Публикация комментариев к соседним PR #2
отклонена интеграцией GitHub (GraphQL и REST 403). Сообщения **не опубликованы**;
готовые адресные заметки сохранены в [EXCHANGE.md](EXCHANGE.md) для ручной отправки.


## Сверка нормалей по пользовательским скриншотам (2026-12-03)

Прочитаны proto-1 `a9af1d20806986cd1c2f431f768a5baa2795a5c3` (`engine/mesh.ts`),
proto-2 `86e943013e9a365e61eeff620cc1cbed328740bf` (`core/geom.ts`, prism),
proto-3 `a25180c4373b591192319c567351797fea434db1` (`geometry/finalize/finalize.ts`).
В proto-1/2 у примитивов плоскости имеют отдельные нормали; в proto-3 общий crease 28°.
В proto-4 старый default 32° ошибочно сглаживал плоскость с фаской 30°:
наклон нормалей торца доходил до 29,91°, давая «веер» в PBR-освещении.
Согласован default 28°, без правки геометрии/материалов. На M10 во всех трёх качествах
верхний торец имеет наклон нормалей 0° и в CPU, и в production GPU buffers.

20 новых тестов (18 реальных конфигураций + синтетическая регрессия/цилиндр),
всего 196/31; production browser дополнен close-up проверками обоих изделий.
Точные измерения, файлы, область переноса и ограничения: [SHADING.md](SHADING.md).
Это унификация политики разделения обработанных кромок, не полная идентичность
алгоритмов вычисления нормалей. Тесты соседей не запускались и их код не менялся.


## Материалы по ориентиру пользователя: proto-3 (2026-12-03)

Зафиксирован источник **76e188dd1edda84a50d60a6e70a6751931ad449a**. Прочитаны
materials.json, materials/{surfaceShader,MaterialLib,processLooks}.ts, environment/studio.ts,
core/createRenderer.ts и lighting/lights.ts. Перенесены параметры покрытий, procedural
local-mm grain и soft studio; Y-up повёрнут в Z-up. Сохранены наш прямой свет,
геометрия/crease 28°, все ID/названия/плотности материалов. Латунь Л63 из источника
не подменяет CuZn39Pb3 в нашем каталоге.

Это **coating-only** адаптация, без process tags, trace-точения и анизотропии proto-3.
Общий portable PBR factory связывает viewport и GLB, custom GLSL в GLB не входит.
Не создаём альтернативный каталог физических констант и не выдаём partial port за parity.
Полная provenance/mapping/проверки: [MATERIALS.md](MATERIALS.md).

227 tests / 32 suites, verify и production browser pass; 551 draft без ошибок.
Новый browser module компилирует все 21 материала как base/highlight с clipping,
проверяет отсутствие shader console errors, UI recolor без перестройки сетки
и фактические clearcoat/iridescence extensions скачанного GLB. Нормали торцов
по-прежнему 0° в трёх качествах. Тесты соседей не запускались; их код не менялся.


## Следы обработки и discrete provenance (2026-12-03)

Повторно просмотрены branch pointers proto-1…4. Актуальные первые рабочие ветки:
proto-1 `arena/2fdef039-parts-lab-proto-1` — `21cf31f914ca9e4fafaa39680e086831cd20f2de`,
proto-2 `arena/c5ca9585-parts-lab-proto-2` — `13f77ba76997603d0f943855937695646ca08b5a`,
proto-3 `arena/cbe7fd77-parts-lab-proto-3` — **`796b386c09dda365a45e8f352ba556efccad854e`**,
proto-4 перед итерацией — `918130e21ba978b36122357489394739ff480657`.
Default main SHA: proto-1 `5fcae618ef1f795b3e6f10e87a0fa7de20435861`,
proto-2 `a416590f106155243102c2e1a3381e76b9d3c6b7`,
proto-3 `b02eabdf5c37716630a0680c7b6679aac9770d2d`,
proto-4 `240260ac1cbe803cae8fd6c16ab5e479f1b1a370`.
Это сверка указателей, не полный повторный аудит кода proto-1/2.

На source SHA proto-3 прочитаны process/tags/assign, processLooks/surfaceShader,
Manifold adapter, materials и surface tests. Перенесены точные process codes 1…12,
явная разметка классов, visual table, cover и безопасный anisotropy frame.
Наш MeshData хранит код на треугольник, proto-3 final mesh — на вершину: layout
различается, прямое копирование массивов недопустимо. JSON surfaceClip — наш явный
параметр апофемы для существующего CSG-каталога. Материалы/единицы/марки не заменяются.

Практически важное отличие: попытка встроить constant vertex property подход
proto-3 в наш asOriginal/setTolerance pipeline дала смешанные коды углов на
копланарном union. Не берём только первый угол: используем faceID, сохраняем
границы разных процессов, без asOriginal на tagged path. Plain path прежний.
Это регрессия нашей адаптации, не объявление всех соседних результатов ошибочными.

254 tests / 33 suites, verify, 551 draft и production browser pass; 10 деталей × 3
качества сохраняют pos/idx/mass/volume/normals при удалении только правил.
Честные границы: десять целевых деталей (с extends), canonical body-Z mapping,
нет per-feature frames/точной меридиональной длины/экспортного запекания.
Источники и формат: [PROCESSES.md](PROCESSES.md). Соседние проекты не менялись;
новые сообщения в их PR не публиковались (предыдущая публикация запрещена правами).


## Постоянные источники mat.lab (2026-12-03)

По указанию пользователя к регулярной сверке материалов добавлены
[mat.lab.proto-1](https://github.com/Ulyanique/mat.lab.proto-1) и
[mat.lab.proto-2](https://github.com/Ulyanique/mat.lab.proto-2). Правило закреплено
в AGENTS.md. Проверены ветки и прочитаны core API/документация на зафиксированных SHA;
наиболее важная несовместимость — два разных JSON-диалекта с одинаковой строкой
`procmat/1`. Кандидаты: GPU baking, ORM-карты, uniform updates, металлические фактуры.
Подробный журнал: [MATERIAL_SOURCES.md](MATERIAL_SOURCES.md).

Это документационная итерация: runtime/каталог/экспорт не менялись, лаборатории
и их тесты не запускались. Проверка обновлений выполняется во время следующих
релевантных задач, не фоновым мониторингом; автоматический импорт не добавлен.
