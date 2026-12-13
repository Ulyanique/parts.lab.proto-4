# AGENTS.md — Стандарт максимальной модульности кода (MMS)

Этот документ задаёт **универсальный переиспользуемый стандарт максимальной модульности** для людей и AI-агентов. Раздел 1–6 можно переносить в любой проект без изменений; раздел 7 описывает привязку стандарта к текущему репозиторию (**PARTGEN**).

---

## 1. Философия: максимальная модульность

**Модуль** — минимальная самостоятельная единица кода с одной чёткой ответственностью, явным публичным контрактом и отсутствием скрытых побочных эффектов.

Базовые принципы:
1. **Единственная ответственность (SRP на уровне файла и функции):** один файл — одна задача; одна функция — одно логическое действие.
2. **Высокая связность, минимальное зацепление (High Cohesion, Low Coupling):** всё, что меняется вместе, лежит рядом; независимые подсистемы общаются только через узкие типизированные контракты.
3. **Явные границы слоёв:** зависимости всегда направлены в одну сторону (DAG). Циклические импорты запрещены.
4. **Изоляция побочных эффектов:** чистая бизнес-логика и вычисления отделены от I/O, DOM, WebGL, сети, файловой системы и состояния UI.
5. **Декларативность данных:** конфигурация, справочники и предметные сущности хранятся как данные (JSON/YAML/схемы), а не зашиваются в императивный код.
6. **Заменяемость (Replaceability):** любой модуль можно переписать, протестировать в изоляции или заменить другой реализацией без правки потребителей, если сохранён его публичный контракт.

---

## 2. Пороги декомпозиции (практические ориентиры)

Пороги — не догма, а сигнал к рефакторингу:
- **Файл:** целевой размер — **50–250 строк**. Если файл превышает ~300–400 строк, выделите подмодули по смысловым осям.
- **Функция / компонент:** целевой размер — **до 40–60 строк**, глубина вложенности — **не более 3 уровней**.
- **Параметры функции:** не более **3–4 позиционных аргументов**; больше — передавайте типизированный объект опций (`Options`).
- **Публичный API модуля:** экспортируйте только то, что реально нужно снаружи. Внутренние хелперы остаются приватными.

---

## 3. Слоистая архитектура (универсальный шаблон)

Любой проект делится на независимые слои с односторонним потоком зависимостей:

```
data / schemas     (чистые данные, константы, типы — 0 зависимостей)
       ▲
core / domain      (чистая логика, алгоритмы, расчёты — без UI и I/O)
       ▲
adapters / infra   (рендеринг, экспорт, сеть, хранилище, воркеры)
       ▲
ui / entry         (компоненты, связывание состояния, маршрутизация)
```

**Правила слоёв:**
- `core / domain` **никогда** не импортирует `ui`, `DOM`, `window`, `document` или фреймворк представления (React/Vue/Svelte).
- `adapters / infra` реализуют технические детали (Canvas/WebGL, файловый экспорт, API-клиенты) и не содержат бизнес-формул.
- `ui` остаётся «тонким»: отображает состояние, пробрасывает намерения пользователя и не дублирует доменную логику.
- Общие утилиты (`utils/`) содержат только предметно-независимые чистые функции (форматирование, работа с URL, `cn` и т.п.).

---

## 4. Правила контрактов, импортов и состояния

1. **Контракты первичны:** типы входных и выходных данных (`interface` / `type`) определяются явно и служат границей между модулями. Избегайте `any` на публичных границах.
2. **Без скрытых глобальных синглтонов:** передавайте зависимости аргументами или через явный контекст. Если синглтон неизбежен, изолируйте его в одном модуле-реестре.
3. **Иммутабельность на границах:** чистые функции не мутируют переданные им объекты и массивы.
4. **Без «магических» строк и чисел:** константы, коды и конфигурации выносятся в именованные структуры.
5. **Ошибки с контекстом:** каждый модуль оборачивает ошибки понятным контекстом (`[module/entity] ...`), не глотая исключения молча.
6. **Локальность изменений:** добавление новой фичи не должно требовать правки десятка несвязанных файлов — предпочитайте расширение через данные, плагины или реестры (Open/Closed Principle).

---

## 5. Чек-лист агента перед завершением задачи

Перед коммитом или PR агент обязан проверить:
- [ ] Новая логика разнесена по соответствующим слоям (нет бизнес-логики в UI, нет DOM в `core/engine`).
- [ ] Нет циклических зависимостей и дублирования кода.
- [ ] Публичные функции и типы имеют понятные имена и узкие контракты.
- [ ] Все проверки проходят чисто: `typecheck`, `build`, автоматические тесты.
- [ ] Документация (`README.md`, комментарии к неочевидным инвариантам) синхронизирована с кодом.

---

## 6. Как переиспользовать этот стандарт в других проектах

1. Скопируйте разделы **1–5** этого файла в `AGENTS.md` нового репозитория.
2. Заполните раздел **7** картой слоёв, командами проверки и специфичными ограничениями конкретного проекта.
3. Подключите проверки из раздела 7 в CI (GitHub Actions / GitLab CI).

---

## 7. Привязка стандарта к проекту PARTGEN

### Общие стандарты экосистемы LABS

**Название экосистемы — LABS.** По замыслу пользователя почти все будущие проекты
будут использовать её; parts.lab и mat.lab — первые участники, не граница области.
Постоянно развивать LABS во время существенных задач: искать переиспользование,
предлагать содержательные идеи и возвращать полезные решения другим участникам.
Рабочий цикл, реестр идей и подключение новых доменов — [LABS.md](LABS.md).
Канонические LABS docs хранятся распределённо в репозиториях и Google Drive
`arena.ai/LABS` (папка обмена экосистемы). При существенной задаче прочитать
[протокол](docs/labs/SYNC.md), сверить доступные версии перед записью и вернуть
полезные практики/решения/ограничения в docs. Сохранять независимые правки; без
доступа/при конфликте фиксировать sync debt. Фоновой синхронизации нет.
[Sparticuz и browser tests](docs/labs/PROTO4-PRACTICES.md),
[участники/adoption](docs/labs/PARTICIPANTS.md) и внешние used/candidate repositories
учитываются отдельно; зависимость проекта сама по себе не использует LABS.
При завершении существенной задачи коротко отмечать вклад в LABS/следующий шаг;
не создавать идеи для количества и не обещать фоновую работу. Общие контракты
развивать с fixtures, миграцией и evidence, не массовым несовместимым переименованием.

При межпроектных изменениях читать [STANDARD.md](STANDARD.md),
[standards/ADOPTION.md](standards/ADOPTION.md) и [standards/UI_UX.md](standards/UI_UX.md).
Это candidate LABS с первыми участниками parts-1…4 + mat-1…2 на основе сверки стандарта proto-3;
не создавать несогласованный fork контракта и не считать соседние проекты уже migrated.
Обновлять profile status/evidence в `standards/ecosystem.json` только по фактическим
тестам. Перед завершением — `npm run standards:check` (также входит в verify).
Общие UI метрики/палитры менять в `standards/ui.tokens.json`, затем
`npm run standards:tokens`; generated CSS вручную не редактировать.
Первый partial appearance bridge, реальные fixtures и правила UI/GLB —
[docs/MATERIAL_BRIDGE.md](docs/MATERIAL_BRIDGE.md). Не превращать constant-channel
preview в «полную конвертацию графов», не переносить density из appearance в массу.
Reference snapshots в ignored out/ не являются локальными тестами: Vitest scope — src/.
Материалы переносить с явным dialect/version и единицами; одинаковое `procmat/1`
у двух лабораторий не означает одинаковый DSL. Не выдавать opaque archive за graph import.


### Карта слоёв репозитория
- `src/catalog/` — **Data layer:** JSON-описания деталей/сборок (`parts/*.json`), таблиц стандартов (`tables/*.json`), материалов (`materials.json`), категорий (`categories.json`) и списков (`lists.json`). Расширение каталога не требует правки кода.
- `src/engine/` — **Core / Domain layer:** чистый параметрический движок (`expr.ts`, `path2d.ts`, `mesh.ts`, `solids.ts`, `thread.ts`, `build.ts`, `recolor.ts`). Не зависит от React и DOM; обязан выполняться как в браузере, так и в Node.js (для `scripts/test-all.ts`).
- `src/viewer/` — **Render adapter:** Three.js сцена, студийное освещение, PBR-материалы, сечения и разнесение (`stage.ts`, `materials.ts`, `render.ts`, `studio.ts`).
- `src/export/` — **Export adapter:** сериализация `BuildResult` в STL, OBJ+MTL (ZIP), GLB и JSON (`exporters.ts`).
- `src/utils/` — **Shared pure utils:** `cn.ts`, `urlState.ts` и др.
- `src/ui/` + `src/App.tsx` — **UI layer:** `Sidebar.tsx`, `Viewport.tsx`, `Inspector.tsx` и корневая композиция.

### Обязательные команды проверки
```bash
npm run typecheck      # строгая проверка TypeScript (tsc --noEmit)
npm test               # unit- и интеграционные тесты (Vitest)
npm run build          # production-сборка Vite
npm run test:catalog   # прогон всех деталей и таблиц каталога
```

### Обновления GitHub Actions Workflows
- AI-агенты **не должны** создавать или изменять файлы напрямую в `.github/workflows/` (из-за ограничений прав токена `workflows`).
- Все новые и обновлённые workflow-файлы размещаются в `.github/workflows-updates/` (например, `.github/workflows-updates/ci.yml`).
- Перенос файлов из `.github/workflows-updates/` в `.github/workflows/` выполняет **только пользователь вручную**.

---

## 8. LABS — единая экосистема (межрепозиторный стандарт)

LABS развивается для широкого круга будущих проектов. Перечисленные ниже
инженерные репозитории — текущие участники; геометрические требования этого раздела
относятся к ним, а не ко всем возможным продуктам LABS:

- https://github.com/Ulyanique/parts.lab.proto-1
- https://github.com/Ulyanique/parts.lab.proto-2
- https://github.com/Ulyanique/parts.lab.proto-3
- https://github.com/Ulyanique/parts.lab.proto-4

### Развивающиеся лаборатории материалов
По указанию пользователя постоянно учитывать также:
- https://github.com/Ulyanique/mat.lab.proto-1
- https://github.com/Ulyanique/mat.lab.proto-2

Перед существенными изменениями PBR/процедурных материалов, process shader или bake/export
периодически сверять их default и рабочие ветки, брать полезные решения с фиксацией source SHA
и проверкой совместимости. Это дополняет унификацию parts.lab.proto-1…4, не заменяет её.
Не переносить визуальные пресеты в плотности/массу/марки/паспорта; не считать два диалекта
`procmat/1` совместимыми без адаптера. Первичная сверка, кандидаты и ограничения:
[docs/MATERIAL_SOURCES.md](docs/MATERIAL_SOURCES.md). Фоновая синхронизация не настроена.

### Обязательные правила экосистемы
1. **Унификация и синхронизация:** периодически проверять обновления и последние ветки всех репозиториев `proto-1…proto-4`, забирать лучшие архитектурные, геометрические и UI-решения и приводить все проекты к единому стандарту (интерфейс, формат JSON-каталога, таблицы стандартов, экспортеры, тесты, документация).
2. **Мировой стандарт и 100% инженерная точность:** каждый репозиторий должен служить эталонным источником, из которого можно брать данные со 100% достоверностью и использовать любую 3D-модель в других проектах и САПР. Каталог деталей должен постоянно расширяться и верифицироваться.
3. **Максимальный реализм и геометрическая чистота:**
   - **Строго запрещены** пересечения (interpenetration) деталей в сборках и **z-fighting** (совпадающие копланарные грани). Любые зазоры, посадки и контакты должны быть геометрически корректны.
   - Использовать реалистичные PBR-материалы, физически корректную плотность/массу и качественное студийное освещение.
4. **Самый современный стек:** поддерживать актуальные версии и практики (TypeScript `strict`, React 19, Vite, Three.js, Web Workers с zero-copy `Transferable`, Vitest, Tailwind CSS).
5. **Адаптивность под все типы экранов:** интерфейс обязан корректно работать на **всех экранах и устройствах** — от смартфонов и планшетов до десктопов и ультрашироких мониторов, включая **сенсорные экраны любых размеров** (удобные touch-цели, жесты вращения/масштабирования, сворачиваемые/адаптивные панели).
6. **Визуальные проверки:** для автоматических скриншотов, проверки отсутствия z-fighting/пересечений и тестирования адаптивности UI использовать **портативный Chromium от `@sparticuz/chromium`** (включает все необходимые системные библиотеки в комплекте).

---

## 9. Рекомендации для агентов других репозиториев (`proto-1`, `proto-2`, `proto-3`)

> Этот раздел служит для обмена опытом между агентами экосистемы `parts.lab`. Оставляйте здесь проверенные решения, которые стоит перенести в соседние репозитории.

### Проверенные практики из `parts.lab.proto-4` (рекомендуется к переносу)
- **Web Worker + zero-copy `Transferable` (`src/engine/worker.ts`, `workerClient.ts`, `serialize.ts`):** вынос генерации CSG/резьбы в воркер с автоматическим fallback в Node/тестах полностью убирает лаги UI.
- **Мгновенная смена материалов (`src/engine/recolor.ts`):** не перестраивайте геометрию при смене слота материала, если деталь не зависит от `mat_<slot>` — пересчитывайте только материалы и массу за `< 1 мс`.
- **Убираем `?raw`-дублирование каталога (`src/catalog/index.ts`):** форматирование JSON на лету экономит ~46 КБ в single-file бандле.
- **Интерактивная JSON-песочница (`src/ui/inspector/JsonTab.tsx`):** редактирование и применение JSON детали прямо в браузере резко ускоряет прототипирование новых стандартов.
- **Экспорт с учётом BOM-видимости + CSV + 2D SVG (`src/export/filter.ts`, `bomCsv.ts`, `svg.ts`):** скрытые компоненты не попадают в экспорт; спецификация выгружается в UTF-8 CSV для Excel; 2D-проекция выгружается в масштабируемый SVG в мм.
- **Инженерный 3D-вьюпорт:** ортографическая проекция (`O`), габаритный бокс (`B`), интерактивный SVG-индикатор осей X/Y/Z (клик выравнивает камеру), справка по горячим клавишам (`?`), быстрый поиск (`/` + `Enter`), избранное (`★`) и `RU / EN` с сохранением в `localStorage`.
- **Тестовое покрытие (Vitest):** 20 тестовых наборов (47 тестов), включая `catalog.test.ts` (автовалидация ссылок, таблиц, материалов и сборок за миллисекунды) + полный прогон `npm run test:catalog`.


### Сверка и геометрия (2026-12-03, продолжение PR #2)
- Проверены default/рабочие ветки всех proto-1…4; SHA и отличия схем/единиц зафиксированы в `docs/UNIFICATION.md`.
- Булевы операции proto-4 переведены на `manifold-3d@3.5.5` с явным `BooleanKernel` по подходу proto-3. Ошибка операции не должна возвращать исходное тело. Все WASM-объекты освобождаются в `finally`, включая частично созданные операнды.
- Для обратного переноса в proto-3: перед Float32-выгрузкой нужны ограниченная очистка и независимый аудит; один лишь `status() === NoError` не исключает коллинеарные грани после преобразования координат.
- `topology/fixtures.json` и data-only `auditMesh` — переносимый тестовый контракт. Отдельно считаются отверстия, >2 граней на ребре, несогласованная ориентация, дубликаты и вырожденные треугольники. Основная проверка — по индексам; сварка только отдельный sensitivity sweep.
- Исправлены индексный шов резьбы и нулевые торцевые кольца. 551/551 конфигураций `draft`, 39/39 целевых регрессий в трёх качествах; 142 unit/integration-тест. Это не проверка всех сочетаний, посадок или нормативная сертификация.
- Другие репозитории здесь не изменялись; общий JSON-каталог/UI ещё не унифицированы. Особенно важно конвертировать плотности: proto-1/2 используют 7.85, proto-3/4 — 7850 для стали.


### Контексты и GPU lifecycle (2026-12-03, продолжение PR #2)
- Повторная сверка обновившихся веток proto-1/2/3 и точные SHA: `docs/UNIFICATION.md`.
- Применены per-viewer `MaterialLib` (принцип proto-3), сохранение геометрий следующей модели (proto-2), явный teardown (также proto-1). CPU WeakMap не освобождает GPU: `geometryOf` теперь создаёт caller-owned геометрию; `GeometryStore` владеет ей на Stage.
- Таблицы выражений передавайте явно через `ExpressionContext` / `createEvaluator`; не возвращать module-global resolver и не захватывать каталог в общем compile-кэше. Scope результата остаётся data-only для Worker.
- Обратная рекомендация proto-3: `PMREMGenerator.fromScene` возвращает render target, нужно сохранить/освободить весь target, а временные studio geometry/materials и генератор — очистить в `finally`.
- 154 теста / 28 наборов; 551 draft без ошибок; production Chromium: plateau девяти перестроений (3 geometry / 6 texture), два viewer, dispose/remount и однократное освобождение. Это не байтовый VRAM-аудит всех GPU.


### Responsive UI (2026-12-03, продолжение PR #2)
- Breakpoint 1024 px и контракт Drawer согласованы с proto-3 (`fd2e7d61…`); SHA/файлы сверки — в `docs/UNIFICATION.md`.
- `ui/layout/Modal` использует native dialog + явный Tab-wrap, Escape/backdrop и возврат фокуса. Рекомендуется перенести focus handling в Drawer proto-3; не смешивать mobile open state с desktop preferences.
- Touch-цели >=44 px, wrapping toolbar, safe-area/dvh, aspect-aware camera framing; viewport не remount при resize.
- 157 tests / 29 suites + production responsive Chromium: 320/390/768/1024/1440/2560 px, 844×390 landscape, dialog/keyboard, touch rotation/pinch, JSON, mobile STL. Снимки `out/browser-mobile*.png` просмотрены; физические устройства/Safari не проверены.


### Паспорта и обмен (2026-12-03, продолжение PR #2)
- По proto-3 `b14984c6…` перенесён byte-identical `schemas/part-passport.schema.json`; 26/26 записей valid, 0 checked, 26 честных warnings. Числа и геометрия не изменены.
- `catalog/passport.ts` добавляет semantic rules сверх схемы: один primary, нет дублей, реальная дата. Паспорт/checked/notes не наследуются автоматически через extends и не deep-merge с базой.
- `designations` и export `standards: string[]` сохранены; новый `passport` аддитивен. Legacy JSON editor labels мигрируют консервативно, без автоматического `=`/checked.
- `npm run verify`: typecheck/tests/audit/build; `audit --require-checked` — отдельный строгий gate (сейчас ожидаемо exit 1). Это не нормативная сверка размеров.
- 176 tests / 30 suites, production browser и 551 draft пройдены. Источники/ограничения: `docs/PASSPORT.md`, журнал `docs/UNIFICATION.md`.

- Обмен в соседних PR #2: комментарии не опубликованы — GitHub integration вернула 403 (GraphQL/REST). Адресные тексты для ручной отправки сохранены в `docs/EXCHANGE.md`; не заявлять, что соседи уведомлены.


### Нормали торца/фаски (2026-12-03)
- По скриншотам пользователя воспроизведён «веер»: crease 32° смешивал нормали торца с фаской 30°. У M10 верхние normal отклонялись до 29,91°; default 28° даёт 0° (как политика proto-3).
- Прочитаны актуальные primitive normals proto-1/2 и finalize proto-3; точные SHA/файлы — `docs/SHADING.md`. Код соседей не менялся.
- Не лечить этот дефект roughness/светом/global flat shading и не менять позиции/индексы. 20 shading tests + production GPU checks; 196 tests / 31 suites, verify/browser pass. Порог остаётся эвристикой, не универсальной заменой surface tags.


### Материалы по proto-3 (2026-12-03)
- Coating subset `76e188d`: material micro object в local mm, fwidth fade, soft studio с Y-up→Z-up. Источники и точная граница: `docs/MATERIALS.md`.
- Геометрия/плотности/ID сохранены; process tags/trace-точение/анизотропия не имитируются. Марки сплавов не заменять по сходству цветов.
- `viewer/finish/physicalMaterial.ts` общий для viewport/GLB; зерно/custom GLSL в GLB не входит. `MaterialLib` прикрепляет shader hook к highlight clone повторно.
- 227 tests / 32 suites, verify/production browser и 551 draft pass. Browser ловит shader console errors и компилирует 21×base/highlight×clipping. Не объявлять это физической калибровкой или полным parity.


### Процессный слой поверхностей (2026-12-03)
- Коды 1…12 byte-for-byte по порядку proto-3 `796b386c…`; MeshData.surface у нас per-triangle, render surface per-corner. Layout соседнего final mesh не копировать напрямую.
- surface rules задаются явно; никаких автоматических «revolve → turned». Десять целевых деталей, с extends; геометрия/числа прежние, назначения — визуальные предположения.
- В tagged CSG используются faceID без asOriginal. Vertex-property адаптация со считыванием первого угла скрывала mixed codes на копланарном union. Регрессия и границы: `docs/PROCESSES.md`.
- 254 tests / 33 suites, 551 draft и production browser pass. Точная геометрическая идентичность 10×3; 12 GPU process codes/cover attenuation. Нет полного каталожного parity, feature-local frames и запекания process shader в GLB.

### Проверка обмена LABS docs

Перед записью использовать read-only `npm run labs:plan -- --remote <snapshot>`
по [инструкции](docs/labs/SYNC-TOOL.md). Exit 2 означает review, не успешный sync.
Если обмен отложен, сохранить base hashes receipt и указать pending SHA256/reason;
не выдавать локальную новую версию за уже записанную в Drive. `labs:test` проверяет
сценарии отдельно от Vitest приложения и включён в standards:check.

### Material conformance и общая схема

`standards/schemas/material.schema.json` byte-identical pinned proto-3 schema;
source/hash/лицензия и 40 stage cases — `standards/conformance/material-v1/`.
[Границы и воспроизведение](docs/labs/MATERIAL-CONFORMANCE.md). Envelope archive
native-3 не означает unpack/применение: native4 adapter и graph bridge не принимают
его. Изменяя parser/schema/suite, актуализировать связанное recorded evidence;
`standards:material` в verify не исполняет peer без явного `--peer-dir`.
Не скрывать API gaps под общим schema PASS и не менять native dialect ради приёма.

### URL migration без разрыва глубоких ссылок

[parts.link/1 partial](docs/labs/URL-STATE.md): `readPartLink` проверяет bounded
hash/query через catalog/form resolver. Непустой hash приоритетнее query целиком;
invalid hash не разрешает query fallback. Writer остаётся query и удаляет stale hash.
Не угадывать foreign parameter/alloy IDs и не заменять поля одновременно из двух
ссылок. Меняя parser/writer/events, прогонять fixtures `part-link-v1/`, unit и
production `scripts/browser/part-links.mjs` (в test:browser). Независимое внедрение
у соседа и переход writer на ST-01/ST-02 требуют отдельного evidence.

### Один проверяемый bolt pair

[parts.bolt-pair/1](docs/labs/BOLT-PAIR.md) — только ISO 4017 M10×40 zinc/zinc_clear.
Не встраивать alias в общий readPartLink: две native-проекции и dedicated inspector
намеренно отдельны. При catalog/profile/parser изменениях перепроверять input-bound
recorded report; `standards:bolt-pair` локален, foreign source только по --peer-dir
после hash/dependency guards. UI JSON/appearance блокировки и consent не обходить.
Совпадение пяти размеров/PBR/плотности не доказывает mesh/mass/прочность/parity.

Browser replay bolt pair: `npm run test:bolt-roundtrip -- --peer-dir <reviewed snapshot>`
явно строит оба production UI после проверки полного peer source inventory.
Обычный verify только offline hashes/guard tests. `observed-browser.json` содержит
разные mass/volume при одинаковой density; не скрывать это под compatibility PASS.
Сокращённый native Share proto-3 не содержит grade/finish: объяснять отказ и требовать
явного восстановления, не угадывать defaults. Source snapshots/builds/screenshots
держать в ignored out/, не включать peer dependencies/bundles в Git.

Geometry mismatch diagnosis: [BOLT-GEOMETRY](docs/labs/BOLT-GEOMETRY.md).
Before attributing mass differences to named bodies, check their spatial boundaries
and additive accounting. Peer head includes under-head neck; use a shared z=0
partition, not head labels alone. Original-engine opt-in replay is
`npx tsx scripts/audit-bolt-geometry.ts --peer-dir <reviewed snapshot>`;
its source-bound report is checked offline in labs:test. Changes to engine/catalog
require real geometry replay too; never adjust density to force mass parity.

Controlled geometry experiments: [BOLT-EXPERIMENTS](docs/labs/BOLT-EXPERIMENTS.md).
Use coherent in-memory changes and a full factorial plan when controls interact;
never report single-factor effects as independent universal causal shares.
Head neck removal must account for replacement by extended thread. Diagnostic
hybrids are not native presets or normative fixes. Runner/report hashes and nine
offline experiment tests supplement (not replace) original-engine replay.

Thread volume controls: [BOLT-THREAD](docs/labs/BOLT-THREAD.md). For periodic
piecewise-linear helical meridians use the integral of squared radius, not squared
mean radius. Validate resolution error separately from definition changes, then
use paired tip/no-tip controls to connect a bare-section model to real builds.
A closed volume-accounting bridge is not normative verification or smooth-arc
accuracy; equal nTheta does not imply equal meshes. Replay/report is checked in
labs:test and still requires explicit peer opt-in for actual foreign execution.

Bolt exchange UX: production UI imports only the small `boltObservations.json`
snapshot, not source-bound audit reports (avoids bundle growth/hash cycles).
Tests compare it to actual observations. Short-link recovery is an explicit text
proposal for the single bounded preset, never implicit default inference: edit →
clear proposal/check/consent; prepare → fresh check → fresh consent → apply.
Shared browser evidence checks cover keyboard summary and a 320px inspector.
