# Принятие стандарта LABS и матрица совместимости

Это снимок первых шести участников **LABS**, не закрытый список будущих проектов.
Широкое назначение и постоянное развитие: [LABS.md](../LABS.md).
Текущий manifest/schema ещё ориентирован на parts/materials; новые домены
добавляются явной миграцией, а не объявляются уже поддержанными.

Сверка **2026-12-03**, перед изменениями текущей итерации. Просмотрены default и
доступные рабочие branch pointers всех шести проектов; выбранные исходники ниже.
Это не автоматический аудит всех веток/PR и не запуск чужих приложений.

| Проект | Прочитанная ветка | SHA |
|---|---|---|
| parts-1 | arena/2fdef039-parts-lab-proto-1 | `21cf31f914ca9e4fafaa39680e086831cd20f2de` |
| parts-2 | arena/c5ca9585-parts-lab-proto-2 | `13f77ba76997603d0f943855937695646ca08b5a` |
| parts-3 | arena/cbe7fd77-parts-lab-proto-3 | `9758e899ebea4b7f2ac72b50ca360b7e1f510f01` |
| parts-4 | arena/7dce8045-parts-lab-proto-4 | `1c5488ba3246528ecc875b61c5827806953e0964` |
| mat-1 | main | `d351d68d93c490b0ea5ca073cecd4c2a43628f3b` |
| mat-2 | arena/0a4cc008-mat-lab-proto-2 | `f0af19729038151b6dfca0b6d11345f8a4bb33b2` |

Прочитаны package.json/index.css выбранных веток; типы `engine/types.ts` parts-1/3,
`core/types.ts` parts-2, `matgen/types.ts` mat-1, `procmat/types.ts` mat-2.
Дополнительно у parts-3 — STANDARD.md, ecosystem.json, Drawer.tsx; у mat-2 —
журнал proto-1-exchange.md. Наши layout/Modal/responsive CSS, URL/state contracts,
процессы и material adapter сверены локально. Новая визуальная оценка соседних UI
не проводилась: наблюдения о них основаны на коде, не на работающих скриншотах.

## Уже существующий стандарт proto-3

В прочитанном SHA `STANDARD.md` помечен **1.3.0 / 2026-12-04**. Дата — метка
источника; наша фактическая сверка 2026-12-03. Он описывает parts-1…4, паспорт,
геометрию, процессы, UI и обмен. Не утверждаем, что файл уже одинаков во всех
репозиториях: наличие такого требования в тексте не подтверждает внедрение.
Наше предложение включает также mat-1/2 и ссылается на существующие контракты,
не присваивая себе следующую версию его ветки стандарта.

| Вопрос | Состояние/расхождение | Предложенное общее правило |
|---|---|---|
| Geometry AST | tree / op / solids / solid, разные tables/params | native dialect + adapter, не выдавать разные AST за один формат |
| Density | 7.85 и 7850 в разных единицах | explicit kg/m³ на общей границе, тест преобразования |
| Graph schema | оба mat lab называют разные JSON procmat/1 | обязательный dialect/version, не угадывать по schema |
| Mesh surface | per-triangle в proto-4 vs per-vertex у соседа | общий codebook, явный layout/длина и invariant одного кода на грань |
| CSG provenance | proto-3 рекомендует vertex props и не faceID; наша адаптация выявила mixed-code union | контракт дискретности результата, backend выбирается по тестам; не закреплять один механизм в общем стандарте |
| Process unknown | proto-3 запрещает 0 в каталоге; у нас частичная разметка | 0 явно unknown; полная проверенная разметка — отдельный уровень, не выдумывать технологию |
| Engineering verification | строгая цель «все размеры проверены» vs фактические unchecked | checked только с источником; статус incomplete/experimental видим и не считается сертификацией |
| Deep links | proto-3 1.3 предлагает hash `#id?params`; proto-4 сохраняет query `?part=…&p.…&m.…` | legacy links не ломать; общий reader/serializer и precedence требуют отдельного migration теста, здесь не реализованы |
| UI themes | proto-3 предписывает dark; разные палитры/имена CSS vars, light proto-4 / dark соседи | semantic tokens + общие behaviors; тема и инструменты — варианты профиля |
| Registry | proto-3 ecosystem.json со self/proto IDs/4 repos | новый schema lab.ecosystem/1 для 6 project IDs; старый registry не перезаписывать этим без адаптера |

## Текущее внедрение, не желаемое состояние

| Профиль | parts-4 | Другие пять проектов |
|---|---|---|
| lab.material.exchange/1 | implemented: schema/API, native round-trip, opaque graph archive | proposed, не внедрён здесь |
| lab.ui/1 | partial: tokens подключены, responsive/focus/touch и reduced CSS motion gate | observed source only, migration planned |
| parts.passport/1 | implemented metadata schema/semantics, 0 checked | отдельные реализации, новый аудит здесь не выполнялся |
| parts.geometry/1 | partial: topology/normal/process tests, не полная инженерная сертификация | нет нового conformance результата |
| lab.appearance.bridge/1 | partial: постоянные PBR-каналы matgen/procmat → visual override → GLB, без изменения engineering | реальные source fixtures, без изменения кода лабораторий |
| lab.graph.adapter/1 | planned: настоящей matgen↔procmat конвертации нет | требуется согласование DSL/units/fixtures |

Источник правды о локальных возможностях — `ecosystem.json` + evidence и результат
тестов. Наличие файла evidence проверяется автоматически, истинность всех его
утверждений — нет. Общая совместимость runtime ещё **не достигнута**.

## План миграции без массовой ломающей переписи

1. **Основа (эта итерация, proto-4).** Candidate specification, manifest schema,
   semantic UI tokens, material envelope с dialect discriminator, negative/round-trip
   tests, offline standards gate в verify. Родные exports/URLs/storage остаются прежними.
2. **Согласование у соседей.** Передать комплект как RFC, обсудить таблицу разногласий.
   Каждый repo добавляет свой manifest и adapter tests. Не копировать self/status поля
   proto-4 и не назначать implemented по факту копирования файла. В другие репозитории
   из текущей ветки изменения не вносятся; уведомление/принятие не заявляется.
3. **UI kit.** Перенести semantic roles и focus/dialog/field/state контракты;
   компоненты React MAY переиспользоваться, но тесты обязательны. Выбрать density/theme,
   проверить контраст, keyboard/text zoom, touch и node graph альтернативы. Общий package
   версионируется отдельно после реального второго потребителя.
4. **Материалы.** Согласовать semantic node registry/port types/units и возможность
   lossless преобразования. Начать с общего subset, выдавать partial/unsupported
   diagnostics, не подменять неподдержанный graph «похожим» цветом. Затем texture/bake
   package с hashes/color space/UV/unit mapping, проверка на реальной детали и в GLB.
5. **Каталог/проект.** Canonical param/value/selection/errors и project bundle только
   после domain fixtures. Размеры/допуски сверяются с изданием стандарта, не голосованием
   каталогов. Legacy readers/deep links сохраняются на объявленный migration period.
6. **Выпуск.** Сквозные fixtures между минимум двумя реальными версиями продуктов,
   documented losses, совместимые версии manifests, затем совместное принятие stable.
   CI workflow изменения только через workflows-updates, пользователь активирует вручную.

## Комплект для переноса

- LABS.md (назначение/идеи), STANDARD.md, UI_UX.md, MATERIAL_EXCHANGE.md и этот migration/RFC document;
- `ecosystem.json` **как шаблон**, schemas, examples, ui.tokens.json/css;
- `src/interop/material.ts` (Ajv + domain type адаптировать явно), contract tests;
- token generator и offline checker как образец; не переносить пути evidence вслепую.

Автоматический мониторинг GitHub или публикация общего npm package не настроены.
Следующие изменения сверяются с новыми branch SHA, журнал обновляется точечно.


## Проверка этой итерации в proto-4

- `npm run verify` — PASS: offline standards gate, TypeScript, **301 тест / 35 suites**,
  паспортный аудит и production build. 47 новых contract/token тестов.
- `npm run test:browser` — PASS на production build/Chromium software WebGL:
  320/390/768/1024/1440/2560 px, coarse desktop и landscape; modal focus/Escape/
  backdrop, keyboard, 44 px, computed shared tokens и CSS reduced-motion,
  Worker/freshness/export/recovery, GPU lifecycle, shading/material/process regression.
- Просмотрены свежие mobile viewport и inspector screenshots; артефакты в ignored
  `out/`, в Git не добавлены. Это не визуальная оценка пяти соседних приложений.
- Новый полный catalog sweep не запускался: geometry/catalog не менялись.
  Сохраняются предыдущие результаты и ограничения в docs/RELIABILITY.md.
- Никаких изменений реальных `.github/workflows/`, обновления зависимостей,
  записи в другие репозитории или автоматического признания ими стандарта нет.


## Первый практический материальный мост

Следующая итерация после исходной общей спецификации:
[docs/MATERIAL_BRIDGE.md](../docs/MATERIAL_BRIDGE.md). Mat-2 рабочая ветка обновлена
до `79c65b1ab0995e08988b07b76eeeb6216d785cd3`, mat-1 SHA прежний. Реальные graph
fixtures проверены source CPU compiler/validator и нашим production WebGL/GLB.
Частичный constant-channel adapter — не полная конвертация графов и не pixel parity.

Проверки этой итерации: **329 локальных тестов / 36 suites**, typecheck/audit/build
и полный production browser PASS. Добавлены 28 unit/negative tests и material-bridge
browser сценарий, включая raw dialect selection, untouched mass/density/Stage/geometry,
source round-trip, stale GLB cancellation, compact inspector/touch targets.
Просмотрены свежие screenshots plastic/bubble/carpaint и desktop/mobile inspector.
Геометрия/каталог не менялись, новый catalog sweep не запускался. Vitest теперь явно
ограничен `src/**/*.test.{ts,tsx}`: чужие тесты из ignored source snapshots не входят
в локальное conformance evidence. Четыре source suites mat-2 (24 теста) также прошли
при первоначальном прогоне, но не включены в итоговые 329 локальных тестов.

## Сведение нормативных профилей · 2026-12-03

Актуальный прочитанный proto-3 snapshot:
`f9537fa61b17c107b2efb9100ec9921b524256ed` (ветка arena/cbe7fd77-parts-lab-proto-3).
Его `standards/README.md` — LABS 0.3.0 **candidate**, source date 2026-12-04.
Не заменяет исторические снимки выше. Сведена одна конкретная машинная граница:
material JSON Schema побайтно одинакова; 40 cases прогнаны на нашем API и реальном
pinned proto-3 parser (CPU, здесь, не запуск соседнего полного UI/test suite).
Детальная карта профилей, ограничения и известные несовпадения API:
[docs/labs/MATERIAL-CONFORMANCE.md](../docs/labs/MATERIAL-CONFORMANCE.md).
Это шаг LABS-011/002/014, не принятие всего нормативного пакета 0.3.0 и не миграция
других репозиториев. Токены, Y/Z-up, keymap и legacy URLs требуют отдельного решения.

## Совместимое чтение URL · 2026-12-03

Тот же pinned proto-3 `f9537fa61b17c107b2efb9100ec9921b524256ed`, ST-01…08
и source URL reader сверены (не исполнены здесь). Proto-4 теперь читает hash и
query через bounded catalog-aware reader, обрабатывает hashchange/popstate; writer
остаётся query-based и удаляет stale hash. `parts.link/1` — **partial**, не ST-02/07
и не миграция parameter/material IDs. 38 data-only migration cases + budget/form/
round-trip tests; production browser lifecycle: [URL-STATE](../docs/labs/URL-STATE.md).
Независимый replay у соседа не заявлен. Старый query остаётся поддержанным.

## Один bolt pair · 2026-12-03

`parts.bolt-pair/1` **partial**: явный ISO 4017 M10×40 preset, zinc ↔ zinc_clear,
плотность 7850 и пять matching dimensions. На **новом** proto-3
`fe773e61708950be7c36cb20eb14a913b40f5b29` реально исполнены readLink/buildHash,
resolveExtends/resolveParams/buildScope (CPU здесь; не независимый peer adoption).
UI: две подписанные native-проекции и обратный перенос с inspection/consent;
обычный URL reader не угадывает foreign IDs. Mesh/mass/прочность/visual parity не
проверены. [Evidence и границы](../docs/labs/BOLT-PAIR.md). Исторические reports
выше сохраняют свои pinned SHA, новый snapshot не заменяет их молча.

### Дополнение: настоящий browser round-trip · 2026-12-03

На том же `fe773e6` собран и открыт исходный proto-3 без source/config patches;
один desktop production-путь обеих лабораторий PASS. `test:bolt-roundtrip` — только
explicit --peer-dir, не обычный verify. Native Share/reload, refusal сокращённого
URL и explicit recovery+consent проверены на настоящих UI/Worker reports.
Mass/volume различаются, density совпадает; ни full peer suite, ни geometry/mass
parity, ни независимое adoption не заявлены. [Report/методика](../docs/labs/BOLT-PAIR.md).
