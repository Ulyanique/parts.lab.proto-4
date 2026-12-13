# lab.material/1 — candidate material exchange boundary

Это **новая оболочка обмена**, не переименование/перезапись `procmat/1` лабораторий.
Schema: `schemas/material.schema.json` (Draft-07, offline). `$id` — идентификатор,
не адрес автоматически загружаемой схемы. API: `src/interop/material.ts`.

## Секции

- `schema: "lab.material/1"`, source-scoped `id`, `name`.
- `source.project` обязателен, `source.revision` — optional точный 40-символьный SHA.
  Для реального переноса кода/пресета revision SHOULD указываться; имя проекта не
  доказывает подлинность или сертификацию документа.
- `appearance` — optional фиксированные PBR factors: `baseColor` (sRGB #rrggbb),
  metalness/roughness и опциональные clearcoat/sheen/iridescence. Толщина плёнки
  `iridescenceThicknessNm: [min,max]` — **nm**, упорядоченный диапазон.
  Это portable subset, не обещание pixel parity или исполнения процесса.
- `engineering.densityKgM3` — optional явная плотность в kg/m³. Если её нет,
  визуальная карточка материала **не может** самостоятельно давать инженерную массу.
- `native: { dialect, version: 1, document }` — исходные данные в именованном диалекте.
  Обязателен хотя бы один из `appearance/native`.

Диалекты:

| ID | Что внутри | Поддержка в proto-4 |
|---|---|---|
| parts-lab.proto-4/material | наш MaterialDef, density в kg/m³ | строгая schema + lossless pack/unpack |
| parts-lab.proto-3/material | MaterialDef proto-3, density kg/m³, optional uv | schema + opaque archive; native unpack и graph bridge отказывают, преобразования в наш каталог нет |
| matgen/graph | JSON-граф mat.lab.proto-1 | только opaque archive, не валидируется/не компилируется как граф |
| procmat/graph | JSON-граф mat.lab.proto-2 | только opaque archive, не валидируется/не компилируется как граф |

Одинаковое `document.schema = procmat/1` **не позволяет выбирать диалект**. Он
должен быть указан явно; ложное объявление не становится валидным executable graph
из-за envelope pass. Будущий graph adapter проверит полный собственный DSL, ссылки,
циклы и ограничения; перевод между DSL может быть lossless/partial/unsupported
только по конкретному набору узлов/версий. Неизвестные dialect/version отклоняются.

## Разделение структурной и семантической проверки

`parseMaterialPackage(text)` проверяет envelope schema, import budget, опасные ключи,
конечные числа и диапазон film. Он не является compiler/validator native graph и
не проверяет истинность source/engineering. Лимиты: 500000 UTF-8 bytes, глубина 48,
50000 посещаемых значений; исключения при нарушении, никаких fetch/eval/GLSL execution.

`packPartsMaterial(id, def, source?)` создаёт detached JSON package, сохраняя все
поддерживаемые native MaterialDef fields. `unpackPartsMaterial(text)` принимает
**только** parts-native dialect, проверяет совпадение native name/density/PBR с
portable секциями и возвращает `{id, definition}`. Конфликт 7.85↔7850 — ошибка,
не повод молча умножать или выбирать одну из копий. Ничего не применяется в UI/каталог
автоматически. Для appearance-only/других диалектов нужен явный адаптер;
инженерный материал требует плотности, visual-only override сохраняет её от детали.

Native schema v1 намеренно закрыта: неизвестные MaterialDef fields требуют нового
контракта/версии и теста сохранности, а не тихого удаления. Все 21 текущих определения
проходят точный round-trip с micro/cover/family/iridescence и без изменения плотностей.

## Примеры и границы

`examples/parts-material.json` — реальный жёлтый цинк proto-4;
`examples/{matgen,procmat}-graph.json` — минимальные **иллюстрации opaque payload**, не
подтверждённые исполнимые графы и не заимствованные проверенные лабораторные пресеты.

Есть отдельный **partial appearance bridge**: [docs/MATERIAL_BRIDGE.md](../docs/MATERIAL_BRIDGE.md).
UI принимает graph envelope либо native JSON с явно выбранным dialect; переносит
только constant PBR subset, сохраняет unsupported source и предупреждает о потерях.
Это не меняет семантику parse/unpack выше и не позволяет передавать graph в native
PARTGEN unpack. Полной graph conversion, texture URI/zip загрузчика и baked maps нет.
Текущий JSON export деталей и legacy deep links не меняются. Profile implemented
означает только это API/schema/fixtures/negative tests; межпродуктовый графовый обмен
пока planned. Следующий этап — согласовать dialect registry и общий набор semantic
nodes/units, затем переносить адаптеры в лаборатории с их независимыми тестами.

## Сведение схем с proto-3

Schema теперь побайтно совпадает с `standards/schemas/lab-material.schema.json`
proto-3 на `f9537fa61b17c107b2efb9100ec9921b524256ed`: добавлены зарегистрированный
native dialect proto-3 и его закрытая structural schema (в том числе uv). Existing
parts-4 pack/unpack не меняют данные. Это аддитивное расширение реестра **для нового
reader**: старый reader, не знающий диалект, по-прежнему законно откажет; формат
`lab.material/1` не переименован. Нельзя просто заменить родной dialect на другой.

`parseMaterialPackage` архивирует foreign native-3 после schema/budget/security
проверок, **не** проверяет его native/portable семантическую эквивалентность и не
применяет его в детали. `unpackPartsMaterial` и graph bridge по-прежнему требуют
собственный поддержанный диалект. Нет автоматического изменения density/UV/appearance.
40 общих cases раздельно проверяют schema, archive4, native4 и реальный pinned
import3; runtime-разногласия не скрыты за schema PASS. Результаты и карта сведения:
[LABS material conformance](../docs/labs/MATERIAL-CONFORMANCE.md).
