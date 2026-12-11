# Постоянные источники: лаборатории процедурных материалов

По указанию пользователя обе лаборатории — развивающиеся источники для периодической
сверки **наряду с parts.lab.proto-1…4**, а не замена межрепозиторной унификации:

- https://github.com/Ulyanique/mat.lab.proto-1
- https://github.com/Ulyanique/mat.lab.proto-2

Перед существенными изменениями материалов, shader/process layer или запекания карт
проверять default **и рабочие ветки**, читать относящийся к задаче код, фиксировать SHA
использованного источника и область переноса. Сверку выполнять в ходе работы над
задачами; фоновый мониторинг или автоматическая синхронизация не настроены.

## Первичная сверка — 2026-12-03

| Репозиторий | Ветка | SHA |
|---|---|---|
| mat.lab.proto-1 | main (единственная на момент сверки) | `d351d68d93c490b0ea5ca073cecd4c2a43628f3b` |
| mat.lab.proto-2 | main | `47432a8eabd7fa13eed5e10756c46bbb124c8068` |
| mat.lab.proto-2 | arena/0a4cc008-mat-lab-proto-2 | `6992f42dce433e8a69cf26e496f3377236265806` |

В proto-1 прочитаны `src/lib/matgen/{README.md,types.ts,material.ts}`, реализация
bake/disposal в `baker.ts`, `presets/metal.ts`; в рабочей ветке proto-2 —
`src/lib/procmat/{README.md,types.ts,three.ts}`, program cache/export/disposal API
в `baker.ts`, `docs/proto-1-exchange.md`. Также просмотрены README/package.json
и деревья файлов перечисленных веток. Это чтение исходников/API, **не запуск**
лабораторий, их тестов или визуальный аудит пресетов.

## Что полезно для PARTGEN

- **Разделение графа, компиляции, GPU-baker и Three-адаптера.** В proto-1 это
  `matgen`, в proto-2 — `procmat`; UI-редактор не требуется переносить вместе с ядром.
- **Изменение численных параметров через uniforms.** В proto-1 bake material
  переиспользуется при неизменном fragment source; proto-2 имеет LRU программ по
  graph signature (24 записи). Полезный ориентир для будущих графов без перекомпиляции
  при каждом движении слайдера, а не повод заменить наш работающий coating shader.
- **Запекание процедур в PBR-карты и PNG export API.** Возможная основа будущего
  текстурного экспорта; это ещё не запекание наших 3D local-mm процессов в UV модели.
- **Общая ORM-текстура:** AO=R, roughness=G, metalness=B; normal maps OpenGL Y+.
  Для интеграции отдельно проверять color space, ориентацию, UV, mipmaps и экспорт.
- **Металлические пресеты proto-1:** разделение крупной неоднородности, мелкого зерна
  и направленных рисок; полезны как визуальный ориентир, не как измерения состава/Ra.
- **Явное владение GPU-ресурсами.** При переносе нужен наш per-viewer lifecycle,
  освобождение полного render target и восстановление renderer state при ошибках.

## Несовместимости и границы переноса

1. **Одинаковое `schema: "procmat/1"` не означает одинаковый JSON.**
   Proto-1 использует `nodes[].inputs` со связью `{node, out}` и отдельный `phys`;
   proto-2 — `nodes[].in` со строкой `"node.output"` и параметры output-ноды.
   Имена узлов также различаются. Нужен явный dialect/source discriminator,
   проверяемый адаптер и fixtures; не выбирать парсер только по полю schema.
2. У лабораторий UV-периодические 2D-графы. Наши покрытия считают шум в локальных мм,
   а process layer использует явные коды поверхностей. Частоты, relief/heightScale
   как долю тайла и tiling нельзя напрямую объявлять миллиметрами или шагом подачи.
3. Плотность, масса, марка сплава, геометрия и паспорт детали остаются в PARTGEN.
   Визуальный PBR-пресет не является источником этих физических/нормативных данных.
4. Не заменять process tags одинаковой brushed-фактурой на всей детали. Анизотропию,
   displacement и сильный relief не включать слепо: сохранить размеры, правильные
   торцевые нормали и безопасный tangent frame. Для новых карт нужны проверки швов,
   фильтрации, масштаба и GPU lifecycle.
5. Зависимости/расширения WebGL, бюджет VRAM, fallback и shader console errors
   проверять на нашем целевом renderer. Новая bake-система не должна ломать
   существующий portable GLB PBR или создавать ложную глобальную anisotropy=1.
6. Любой перенос — отдельная проверяемая итерация: source SHA, узкий модуль/адаптер,
   тесты контрактов, browser screenshots, ограничения и соблюдение лицензии.

**В этой итерации runtime-код, материалы, зависимости и экспорт не менялись.**
Зафиксированы источники, первичные наблюдения и порядок будущей сверки.


## Общий стандарт и повторная сверка

В рамках общей стандартизации повторно просмотрены выбранные branches/SHA:
[standards/ADOPTION.md](../standards/ADOPTION.md). У mat-1 main SHA не изменился;
у mat-2 прочитана рабочая ветка `arena/0a4cc008-mat-lab-proto-2`,
`f0af19729038151b6dfca0b6d11345f8a4bb33b2`. Это source review, не прогон лабораторий.

Добавлены [lab.material/1](../standards/MATERIAL_EXCHANGE.md), явные dialect IDs,
opaque graph fixtures и локальный native material adapter. Прямая конвертация
matgen/procmat графов, UI import и bake остаются planned, не «уже поддерживаются».
Общие UI/UX tokens/контракты — [STANDARD.md](../STANDARD.md), принятие у соседей
требует отдельных изменений и тестов в их репозиториях.


## Первый runtime-перенос постоянных каналов

[docs/MATERIAL_BRIDGE.md](MATERIAL_BRIDGE.md) фиксирует следующую итерацию:
mat-1 main прежний; mat-2 рабочая ветка `79c65b1ab0995e08988b07b76eeeb6216d785cd3`.
Теперь есть UI import native JSON с явным dialect и lab.material/1, реальная
preset-derived fixture matgen и два JSON из exported library procmat. Source CPU
compile/validation + наш production GPU/GLB scenario проверены; исходные lab UI/GPU
не запускались. Только постоянные PBR-каналы, инженерные данные из лабораторий
игнорируются, полная graph conversion/bake остаются planned. MIT notice сохранён.
В mat-2 также прочитаны новые LABS draft/parts exchange docs; appearance/1/scaleMm
не объявлены принятыми здесь без согласования. Это дополняет, а не переписывает
исторические записи выше.
