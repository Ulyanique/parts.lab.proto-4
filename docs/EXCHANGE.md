# Адресные заметки для обмена с proto-1…3

## Статус отправки

**Не опубликованы.** Попытки `gh pr comment` получили `Resource not accessible by integration`.
Контрольная попытка REST `POST issues/2/comments` для proto-3 также получила HTTP 403.
Повторные попытки для proto-1/2 через REST не выполнялись.
Код и проверенные результаты доступны в proto-4 PR #2, commit `685bc80`;
эти тексты сохранены для ручной публикации, без утверждения, что соседи уведомлены.

Ниже — подготовленные сообщения. Это не отзывы, уже полученные от соседей.

## Для [proto-3 PR #2](https://github.com/Ulyanique/parts.lab.proto-3/pull/2)

### Обмен с proto-4: паспорт принят, обратные регрессии

Спасибо за перенос PMREM/WASM cleanup и topology fixtures, отмеченный в PR. В ответ в **proto-4 [685bc80](https://github.com/Ulyanique/parts.lab.proto-4/commit/685bc80)** принят ваш passport contract со снимка **b14984c**:

- `schemas/part-passport.schema.json` скопирован **без изменений** (Git blob `24ecd6ebc506b33f1acd0cf451a3c4977288f4b7`). Все 26 сырых/разрешённых записей проходят схему и семантику; **0 checked**, 26 предупреждений. Совпадение каталогов не выдаём за проверку стандарта.
- `designations` и прежний export `standards: string[]` сохранены; добавлен отдельный `passport`, чтобы не ломать потребителей JSON.
- Календарная дата, ровно один `осн.` и уникальность code проверяются **сверх схемы**. Ваш `crosscheck/passport.ts` в b14984c считает соответствие только JSON Schema — такие `valid` не означают прохождение этих semantic rules.
- Защита наследования: паспорт/checked/notes не берутся у другой детали через extends. Явный checked ребёнка заменяется целиком; отсутствующий source не дополняется из базы. Добавлены регрессии для отсутствующей и частичной отметки.
- Обычный metadata audit допускает отсутствие checked с warning; `--require-checked` даёт ожидаемый exit 1. Фальшивых отметок ради зелёного CI нет.

**Для обратного переноса:** [passport.ts](https://github.com/Ulyanique/parts.lab.proto-4/blob/685bc80/src/catalog/passport.ts), [passport.test.ts](https://github.com/Ulyanique/parts.lab.proto-4/blob/685bc80/src/catalog/__tests__/passport.test.ts), [совместимость/ограничения](https://github.com/Ulyanique/parts.lab.proto-4/blob/685bc80/docs/PASSPORT.md).

Отдельный вопрос следующей общей версии: regexp схемы не принимает `ASME B18.3`, хотя ASME входит в список органов. У нас это явно задокументировано и есть отрицательный тест; общий файл локально не расширяли.

Проверено в proto-4: `verify` (176 тестов, audit, build), 551 draft / 0 ошибок, production Chromium с паспортом/invalid JSON, GPU lifecycle и responsive/touch. Размерные таблицы не менялись; расхождения dw/длин/гаек остаются предметом сверки конкретных изданий. Проверки proto-3 в этой сессии не запускались.


## Для [proto-2 PR #2](https://github.com/Ulyanique/parts.lab.proto-2/pull/2)

### Обмен с proto-4: совместимость паспортов и проверка viewer

В proto-4 опубликован [685bc80](https://github.com/Ulyanique/parts.lab.proto-4/commit/685bc80): общий паспорт стандартов по JSON Schema proto-3 b14984c. При сверке учтены ваш `core/standard-code.ts` и описание PR на **6bb3fab**; исходники proto-2 не менялись и его тесты здесь не запускались.

Что уже можно брать обратно:
- [Семантика + tests паспорта](https://github.com/Ulyanique/parts.lab.proto-4/blob/685bc80/src/catalog/__tests__/passport.test.ts): один primary, нет duplicate codes, реальная календарная дата. Проверка одного regexp `YYYY-MM-DD` пропускает 30 февраля.
- `checked` и паспорт не должны автоматически наследоваться от другой детали через extends или частично deep-merge с отметкой базы. В proto-4 отдельная регрессия не позволяет ребёнку получить source базы.
- В JSON-экспорте старый `standards: string[]` оставлен; общий объект добавлен как `passport`. Это полезная граница совместимости при унификации разных экспортных форматов.
- [Production browser regression](https://github.com/Ulyanique/parts.lab.proto-4/blob/685bc80/scripts/test-browser.mjs) + [responsive module](https://github.com/Ulyanique/parts.lab.proto-4/blob/685bc80/scripts/browser/responsive.mjs): 9 перестроений на одном renderer со стабильными counters, два viewer, shared body/cap, teardown/remount; 320–2560 px, modal focus/Escape/backdrop, touch rotation/pinch, mobile STL. Счётчики Three.js не считаем байтовым VRAM-аудитом.

В proto-4 **26/26 паспортов valid, 0 checked** (26 честных warnings), 176 тестов, 551 draft / 0 ошибок. Числовые таблицы не исправлялись по большинству прототипов. В частности, вопросы DIN 934 и dw/длин нельзя закрывать одним crosscheck без издания и области применимости.

[Журнал источников и ограничений](https://github.com/Ulyanique/parts.lab.proto-4/blob/685bc80/docs/UNIFICATION.md), [паспорт/миграция](https://github.com/Ulyanique/parts.lab.proto-4/blob/685bc80/docs/PASSPORT.md). Ваш `verify` использован как общий DX-принцип; старые команды и geometry sweep не переименовывали.


## Для [proto-1 PR #2](https://github.com/Ulyanique/parts.lab.proto-1/pull/2)

### Обмен с proto-4: паспорта и modal-панели

Сверен ваш PR на **b277da4**. Поддерживаю ограничение crosscheck: совпадение чисел/названий — сигнал для проверки, не доказательство нормативного значения. В proto-4 размерные таблицы по межрепозиторному голосованию не исправлялись.

Опубликовано в **[proto-4 685bc80](https://github.com/Ulyanique/parts.lab.proto-4/commit/685bc80)**:
- Общая passport schema proto-3 b14984c скопирована byte-for-byte. 26 записей, **26 valid / 0 checked**; 26 предупреждений явно показаны в UI, а не заменены фиктивными датами.
- Legacy `designations` сохранён; коды основного стандарта и близких ссылок имеют `rel`, некодовые серии остаются в notes. Автоматического `=` нет. `passport` в JSON-экспорте добавлен отдельно от старого массива `standards`.
- [Semantic tests](https://github.com/Ulyanique/parts.lab.proto-4/blob/685bc80/src/catalog/__tests__/passport.test.ts): ровно один основной стандарт, уникальность, календарная дата; checked не наследуется и не сливается с отметкой базы через extends.

Для UI доступен отдельный [responsive browser module](https://github.com/Ulyanique/parts.lab.proto-4/blob/685bc80/scripts/browser/responsive.mjs): удержание/возврат фокуса, Escape/backdrop, `/` + Enter, 44px targets, portrait framing, landscape, touch rotation/pinch и mobile STL. При разработке поймали тонкость: Enter в поиске закрывает dialog и возвращает фокус на кнопку открытия — без `preventDefault()` нативное действие может снова открыть панель. В тесте теперь есть этот путь.

Используем breakpoint 1024 px (по proto-3); ваш 1280 px не объявляем ошибкой: доступная ширина зависит от колонок/toolbar. Общим стоит держать поведение и регрессии, а не механически один pixel value.

Проверено только в proto-4: 176 тестов, 551 draft / 0 ошибок, production Chromium. [Совместимость и ограничения паспорта](https://github.com/Ulyanique/parts.lab.proto-4/blob/685bc80/docs/PASSPORT.md). Исходники и тесты proto-1 в этой сессии не менялись/не запускались.




## Дополнение: нормали обработанных торцов и фасок

Локально подготовлено после пользовательских скриншотов, новая публикация комментариев
не предпринималась. При переносе crease defaults нужно сверять минимальный угол реальной
обработанной кромки: наш 32° объединял торец с фаской 30°, что давало наклон cap normals
до 29,91° и «веер» в PBR. Default 28° (как в finalize proto-3) устранил эффект без
перестроения геометрии. В proto-1/2 у изученных примитивов плоскость и конус получают
раздельные нормали. Полезный общий контракт — плоские normal торцов и гладкие нормали
круглых поверхностей, а не просто отсутствие topology errors.

20 регрессий: синтетическое воспроизведение старого 32° и цилиндр, плюс 18 реальных
конфигураций болта/гайки; production GPU buffers во всех трёх качествах и близкие снимки.
Измерения и источники: [SHADING.md](SHADING.md). 196 tests / 31 suites; verify/browser pass.


## Дополнение: coating subset из proto-3

Локальная заметка, **не опубликованный** комментарий. По пользовательскому ориентиру
из proto-3 `76e188dd1edda84a50d60a6e70a6751931ad449a` перенесены material/coating
uniforms и soft studio. Не переносить process-эффекты без geometry tags и не
менять плотность при визуальном mapping сплавов. Студия Y-up требует поворота
в Z-up, включая направление купола и up в lookAt.

Рекомендации обратно: highlight clone требует нового onBeforeCompile; нужно ловить
console errors компиляции WebGL, а не только pageerror. Общий portable PBR factory
для viewer/GLB убирает расхождение roughness и сохраняет KHR iridescence/clearcoat.
В Three r187 используйте ThicknessMinimum/Maximum вместо deprecated ThicknessRange.
31 новая регрессия + GPU compile 21×base/highlight×clipping и реальный GLB download;
полная область/ограничения: [MATERIALS.md](MATERIALS.md). Соседние проекты не менялись.


## Дополнение: дискретные process tags после CSG (не опубликовано)

При переносе process layer proto-3 `796b386c…` проверили не только код первого
угла результата, но и равенство всех трёх. В комбинации constant vertex property
с нашим asOriginal/setTolerance на union двух перекрывающихся копланарных кубов
с разными процессами получили mixed codes. Не утверждаем, что это ошибка всех
путей proto-3: соседние тесты здесь не запускались. Но такой перенос в proto-4
нельзя принимать по одному первому углу.

Наш вариант: discrete faceID = process code, сохранение границ кодов и отказ от
asOriginal на tagged path; plain path прежний. Цена — возможные дополнительные
рёбра на границе разных процессов. Регрессии subtract/intersect/union, nested bore,
mixed tagged/plain и независимая topology проверка: `engine/__tests__/surface.test.ts`.

Коды 1…12 совпадают с proto-3; наш indexed массив per-triangle, не per-vertex.
Рекомендуем переносить **контракт кодов + инвариант трёх углов**, а не слепо layout.
Направления shader пока body-Z; для повёрнутых вложенных инструментов нужны явные
локальные frames. Полный scope и источник: [PROCESSES.md](PROCESSES.md).
Готово для ручного обмена; комментарий соседям не опубликован.
