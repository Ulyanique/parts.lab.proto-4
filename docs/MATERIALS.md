# Материалы и студия: перенос из proto-3

> Ниже зафиксирована первая, coating-only итерация (`918130e`). Следующим шагом
> добавлены явные коды процессов и анизотропия для выбранных деталей:
> **[PROCESSES.md](PROCESSES.md)**. Указанные ниже «нет process layer» и 227 тестов
> относятся к первой итерации, не к текущему состоянию.

## Источник и граница унификации

Ориентир пользователя — материалы **parts.lab.proto-3**. Прочитаны исходники
на зафиксированном commit [76e188dd1edda84a50d60a6e70a6751931ad449a](https://github.com/Ulyanique/parts.lab.proto-3/tree/76e188dd1edda84a50d60a6e70a6751931ad449a):

- `src/catalog/materials.json` — цвета, PBR, зерно покрытий и плёнка жёлтого цинка;
- `src/viewer/materials/surfaceShader.ts`, `MaterialLib.ts`, `processLooks.ts` —
  разделение покрытия и технологического процесса, shader hooks и uniforms;
- `src/viewer/environment/studio.ts` — светлый купол и мягкие аддитивные панели;
- `src/viewer/core/createRenderer.ts`, `src/viewer/lighting/lights.ts` — сверка тонмаппинга/света.

Перенесён **слой материала/покрытия и отражающее окружение**, а не весь viewer.
В proto-3 есть технологическая разметка поверхностей из геометрического ядра,
следы точения/шлифования и направленная анизотропия. Здесь их **нет**: наносить
точение на все грани шестигранника вместо реальной разметки было бы неверно.
Геометрия, crease 28°, единицы, плотности, марки сплавов и паспорта не менялись.
Код и тесты соседнего репозитория не изменялись/не запускались.

## Контракты

`MaterialDef.micro` поддерживает прежние `fine | turned | none` и новый data-only объект:

```ts
{ scale, bump, rough, mottle, mottleAmp, tint? }
```

`scale` / `mottle` — частоты в обратных миллиметрах; `bump` — амплитуда рельефа
в локальных миллиметрах; `rough` / `mottleAmp` / `tint` — безразмерные вариации.
Позиция берётся до instance transform: покрытие следует за деталью, не за камерой.
Процедура не зависит от UV, поэтому не добавляет UV-шва. `fwidth` гасит зерно
при периоде меньше примерно трёх пикселей. Это фильтрация, не гарантия отсутствия
любого муара на всех GPU/масштабах.

- `viewer/finish/surfaceShader.ts` содержит только покрытие: вариации roughness,
  оттенка, derivative bump и толщины тонкой плёнки. Защита от нормализации нулевого
  вектора предотвращает NaN при вырожденных screen-space derivatives.
- `patchFinishShader` проверяет якоря Three.js и явно падает при несовместимом
  обновлении chunks. `customProgramCacheKey` общий, значения передаются uniforms.
- `MaterialLib.highlight()` заново прикрепляет shader hook: `Three.clone()`
  не переносит `onBeforeCompile`. Base/highlight сохраняют единое покрытие.
- Объект `micro` не выделяет CanvasTexture. Legacy строки продолжают использовать
  прежние текстуры и per-viewer владение ими. Teardown/PMREM target ownership сохранены.
- `viewer/finish/physicalMaterial.ts` — единый portable PBR factory для viewport
  и GLB. Удалён скрытый множитель roughness 1.12 из viewer. Используются актуальные
  Three `iridescenceThicknessMinimum/Maximum`, без deprecated Range API.

### Каталог

| proto-4 ID | Ориентир proto-3 |
|---|---|
| zinc_clear / zinc_yellow | zinc / zinc_yellow |
| black_oxide / steel_plain | black / plain |
| steel_hardened, bearing_steel | bearing |
| stainless_a2 / stainless_a4 | a2; A4 с отдельным оттенком |
| bearing_ceramic / cage_steel | ceramic / sheet |
| brass | brass, только визуальные параметры |
| nbr / fkm | одноимённые эластомеры |

Для бронзы, алюминия, чугуна, полиамидов, воронения и фосфатирования сохранены
локальные базовые цвета/roughness; добавлено адаптированное зерно. Точного
сопоставления марок для этих записей не заявляем. Имена, ID, families и плотности
всех **21** записей сохранены. Например, латунь proto-3 Л63/8440 не подменяет нашу
CuZn39Pb3/8470 кг/м³. Визуальный цвет не подтверждает физический состав покрытия.

Жёлтый хромат использует менее насыщенную базу `#cdb56e`, iridescence 0.5,
IOR 1.5 и пространственно меняющуюся плёнку **300–420 нм**. Это художественная
PBR-модель покрытия, не спектральное измерение и не нормативная толщина реального слоя.

### Студия и экспорт

Купол имеет ненулевую линейную яркость пола/горизонта/потолка. Софтбоксы —
мягкие аддитивные панели, кольцо уходит ниже горизонта. Проверяется отношение
**заданной мощности отдельной панели** к минимальной компоненте горизонта ≤20:1;
это не измеренный максимум всей результирующей HDR-карты (панели складываются).
Система координат proto-3 Y-up повернута в нашу Z-up: `[x, y, z] → [x, -z, y]`.
NeutralToneMapping/exposure 1 уже совпадали. Локальный прямой свет и ground/shadows
не заменялись, поэтому пиксельного совпадения с proto-3 не заявляем.

GLB содержит обычные PBR factors и стандартные `KHR_materials_clearcoat`,
`KHR_materials_iridescence`, `KHR_materials_sheen`, когда они нужны. Процедурный
GLSL, зерно и пространственная неоднородность плёнки **не экспортируются**;
толщина экспортируется диапазоном. GLB в стороннем viewer зависит от его света
и поддержки расширений; одинаковые базовые параметры не означают одинаковый снимок.
STL не содержит материалов, OBJ/MTL остаётся более простым представлением.

## Проверки

- **31 новый тест**, всего **227 / 32 набора**: реальные Three shader chunks,
  fail-fast при смене якоря, независимые uniforms, legacy строки, highlights,
  disposal, PBR всех 21 материалов, ориентация/мягкость студии.
- `npm run verify`: typecheck, tests, паспортный audit и production build проходят.
  Паспорта по-прежнему 26 valid / 0 checked / 26 warnings; сертификации не добавлено.
- `npm run test:catalog -- --json=out/geometry-report-materials-draft.json`:
  **551 draft**, 0 errors / 0 geometry failures. Это не все сочетания трёх качеств.
- `npm run test:browser`: production Worker/fallback, freshness/download,
  responsive, lifecycle, normals и новый `scripts/browser/materials.mjs`.
  Все 21 определения компилируются на GPU как base/highlight, с clipping и без;
  ошибки WebGL shader compilation отслеживаются через console, не только pageerror.
- Через UI проверены болт/гайка с бесцветным и жёлтым цинком, чернением, A2,
  шайба с латунью; recolor сохраняет UUID геометрии. Реальный скачанный жёлтый GLB
  проверен на roughness/clearcoat/iridescence extensions.
- Торцы болта/гайки в трёх качествах всё ещё имеют наклон normals **0°**,
  при `flatShading=false`. Материал не используется для маскировки «веера».
- Просмотрены production снимки болта, гайки и шайбы
  `out/browser-material-*.png` (генерируемые, не коммитятся).
  GPU plateau при девяти перестроениях: **3 geometry / 5 textures**;
  отсутствие roughnessMap у процедурного покрытия ожидаемо, legacy disposal покрыт unit tests.

Это проверка в портативном Chromium, не физическая калибровка материалов, не
Safari/physical-device сертификация и не полный визуальный аудит каталога.
