# LABS: первый мост mat.lab → parts.lab

Эксперимент **LABS-003**, 2026-12-03. Реализован **частичный перенос постоянных
PBR-каналов** из двух native dialects, применение к детали и GLB-export.
Это не полная конвертация графов, не baked maps и не pixel parity с лабораториями.

## Как попробовать

1. Открыть деталь → **Инспектор → Параметры → LABS · Внешний вид из mat.lab**.
2. Выбрать встроенный реальный пример либо загрузить/вставить JSON.
   Для экспортированного native графа обязательно указать **mat.lab.proto-1 · native
   matgen** или **mat.lab.proto-2 · native procmat**; автоматического угадывания нет.
   Для нашего envelope выбрать **LABS envelope · lab.material/1**.
3. Нажать **Проверить материал LABS**: увидеть source/dialect/revision, точные значения
   к переносу и диагностику того, что НЕ перенесено. Выбрать базовый material ID.
4. Отметить **Принимаю потери и частичный вид** и применить. Меняется внешний вид
   всех тел с этим material ID **в текущей детали**, не глобальный инженерный каталог.
5. GLB сохраняет итоговые PBR-факторы. Кнопка скачивания envelope сохраняет исходный
   граф без потерь; она **не** сохраняет итоговый hybrid look/выбранный base material.
   Удалить вид можно отдельной кнопкой; общий Reset также очищает вид этой детали.

Вид живёт только в памяти текущей сессии/детали. После reload он исчезает; ссылка и
JSON детали его не переносят. При смене детали вид не распространяется на другие
изделия; при возврате в той же сессии восстанавливается для прежней детали.
Новый draft/ошибка import не заменяют уже применённый вид. Смена формата/текста/
целевого материала снимает согласие и требует повторной проверки/подтверждения.

## Исходники и реальные fixtures

Проверены default и доступные рабочие branch pointers обеих лабораторий:

- mat-1 `main`: `d351d68d93c490b0ea5ca073cecd4c2a43628f3b` (без изменения).
- mat-2 `main`: `47432a8eabd7fa13eed5e10756c46bbb124c8068` (без изменения);
  рабочая `arena/0a4cc008-mat-lab-proto-2` обновилась до
  `79c65b1ab0995e08988b07b76eeeb6216d785cd3` — выбранный источник этой итерации.

Source fixtures и MIT notice: [standards/fixtures/material-bridge](../standards/fixtures/material-bridge/README.md).
Matgen plastic сгенерирован реальной preset factory исходного builder/nodes/layout;
procmat bubble/carpaint взяты из экспортируемого каталога `materials/*.json`.
На точном исходном коде matgen `compile` и procmat `validateGraph/compileGraph`
прошли для выбранных fixtures (CPU). GPU-рендер исходных лабораторий не запускался.

| Источник | Точно перенесено | Что существенно отсутствует |
|---|---|---|
| mat-1 synthetic_plastic_glossy | sRGB #d11d2a из constant color node, metalness=0 из output default, clearcoat=.6, coat roughness=.05 | roughness связана со scratches: сохраняется от базового материала; height/noise не переносятся |
| mat-2 glass.bubble | white, roughness=0, metalness=0, iridescence=1/IOR1.33/200…800nm | transmission/thickness/IOR/height не поддерживаются: это **непрозрачный** thin-film look, не стекло и не пузырь |
| mat-2 synth.carpaint | clearcoat=1, coat roughness=.03, постоянные film defaults | baseColor/roughness/metalness процедурные: сохраняются от детали; не воспроизводится автоэмаль/металлические хлопья |

Примеры специально показывают как перенос, так и существенные потери. Золото,
пластик или стекло в названии источника не меняют сталь, массу, марку или паспорт.

## Контракты и безопасность

- `src/interop/material.ts`: общий `parseBoundedJson` используется и envelope, и raw
  import. Лимиты прежние: 500000 UTF-8 bytes, глубина 48, 50000 значений;
  dangerous keys и non-finite числа отклоняются.
- `graphBoundary.ts`: явный dialect/version, согласованные id/name/schema,
  1…512 узлов, node IDs, object params/inputs, уникальность, ссылки и циклы.
  Это structural subset guard, **не полный валидатор DSL**. Неизвестные типы/порты
  не компилируются, связанный с ними PBR-канал получает diagnostic вместо догадки.
- `inspectAppearance(text, rawDialect?)`: без rawDialect нужен `lab.material/1`.
  С явным rawDialect native JSON оборачивается в envelope с source.project=external,
  **без придуманного SHA/подлинности**. Произвольный source metadata не аутентифицирован.
  Отчёт `labs.appearance-bridge/1` — локальный экспериментальный API, не новый
  согласованный межпродуктовый graph standard.
- Читаются только unlinked output constants и прямые constant nodes:
  matgen `color/value`, procmat `input.color/input.value`, соответствующие
  порты color/value. Пространственные узлы, mix/math/ramp/UV не исполняются и
  не усредняются. Даже неактивный constant fallback output params **не** подставляется
  вместо подключённого процедурного провода.
- Переносятся color/metalness/roughness/clearcoat/clearcoatRoughness/iridescence/
  iridescenceIOR/film range. Отсутствующий unlinked input использует pinned default
  соответствующего dialect; procedural input сохраняет base value с diagnostic.
  Invalid scalar/color/film range — ошибка, не clamp/приблизительная замена.
- `appearanceCatalog` повторно извлекает whitelist из source; произвольные поля
  patch не могут менять density/name/family/геометрию. Даже явная внешняя density
  или engineering из envelope **не применяются**. Portable appearance в graph
  envelope тоже игнорируется с diagnostic, чтобы не выбирать молча одну из копий.
- Для visual override local micro отключён (`none`), process visibility подавлена
  (`cover=1`), чтобы не выдавать старый shader детали за процедурную фактуру источника.
  Исходные process tags, инженерный каталог и BuildResult не изменены.
- Никаких URL/fetch, текстур, eval/GLSL execution или динамических dependencies
  из импортированного файла. Исходный envelope доступен отдельно без изменения.

## Renderer и экспорт

Дисплейный каталог отделён от каталога, используемого resolve/Worker/массовыми
расчётами. Stage/renderer и геометрия не пересоздаются при смене вида: обновляются
MaterialLib definitions с освобождением старых материалов, refresh base/highlight/cap.
Это также не сбрасывает camera/viewport state.

GLB использует тот же `physicalMaterial` и итоговые PBR-факторы, color переводится
sRGB→linear как раньше; mm/Z-up→m/Y-up не менялись. Текстур/graph shader в GLB нет.
Async export freshness теперь учитывает **display catalog**, а не только geometry
result/def: смена вида во время экспорта отменяет устаревший download.

STL/SVG не сохраняют материал, OBJ/MTL — упрощённый цвет, PNG — текущий вид.
Ссылка/JSON детали и source envelope не являются проектным bundle визуального override.
Все эти потери показаны до применения и возле export bar.

## Проверки и следующий шаг

- Unit/negative tests: реальные fixtures, оба dialects/raw import, defaults,
  precedence wires vs fallback, ограничения/циклы/links, whitelist и инженерная изоляция.
- Production browser: реальные JSON → подтверждение → WebGL → скачанный GLB;
  color/roughness/metalness/clearcoat/film, неизменная масса/плотность/геометрия/Stage,
  source envelope round-trip, атомарный bad import, stale GLB cancellation и compact
  drawer/touch targets. Скриншоты сохраняются в ignored `out/`.
- `standards:check` проверяет три actual-source fixtures офлайн; новый профиль
  `lab.appearance.bridge/1` **partial** отделён от planned `lab.graph.adapter/1`.

Следующий полезный эксперимент LABS-003: source-side bake общего ORM/normal/baseColor
и проверка масштаба/UV на конкретной детали, чтобы перенести как раз те каналы,
которые теперь честно помечены unsupported. До него partial look не становится
проверенной полной совместимостью runtime двух приложений.

## Новые предложения стандарта у mat-2

На выбранном SHA прочитаны `docs/lab-standards.md` (0.1-draft, source date
2026-12-04) и `docs/parts-lab-exchange.md`. Дата здесь — метка исходного документа,
не утверждение о хронологии локальной проверки. В источнике предложены `appearance/1`, scaleMm и bake ZIP;
не объявляем их уже реализованными/принятыми здесь. Сохраняем `lab.material/1`;
согласование appearance envelope, единиц tiling и полного списка PBR — следующий RFC,
а не тихое переименование. Старые замечания source docs о наших утечках/CSG относятся
к прочитанным ими версиям, не отменяют текущие локальные тесты.
