# Реальные source fixtures для первого моста LABS

Не путать с иллюстративными opaque examples в `standards/examples/`.
Эти envelopes содержат реальные native graphs, без редактирования художественных
параметров, без извлечённых из изображений значений и без инженерной плотности.
Source metadata — provenance, не проверка подлинности произвольного пользовательского файла.

| Файл | Источник | SHA / получение |
|---|---|---|
| matgen-plastic.json | mat.lab.proto-1 main, `src/lib/matgen/presets/manmade.ts`, synthetic_plastic_glossy | `d351d68d93c490b0ea5ca073cecd4c2a43628f3b`; выполнена реальная preset factory с исходными builder/nodes/defaults/layout |
| procmat-bubble.json | mat.lab.proto-2 arena/0a4cc008-mat-lab-proto-2, `materials/glass.bubble.json` | `79c65b1ab0995e08988b07b76eeeb6216d785cd3`; исходный JSON помещён в native.document |
| procmat-carpaint.json | та же ветка, `materials/synth.carpaint.json` | тот же SHA; исходный JSON помещён в native.document |

Одноразовая проверка на исходном pinned коде: matgen `compile` прошёл;
оба procmat прошли `validateGraph` и `compileGraph`. Это CPU-проверки исходных DSL,
не GPU-рендер лабораторий и не гарантия browser parity. Загруженные исходники и
scratch generator остались в ignored `out/material-bridge/`, не стали runtime dependency.

Воспроизведение: скачать исходники на точном SHA, вызвать
`manmadePresets.map(factory => factory()).find(doc => doc.id === "synthetic_plastic_glossy")`
для matgen; для procmat прочитать указанные `materials/*.json`. Обернуть документ
без изменения в `lab.material/1`, указав id/name/source.project/source.revision и
`native: {dialect, version: 1, document}`. Не угадывать диалект по `procmat/1`.
Обновление snapshots — явная сверка/PR с новым source SHA, не авто-fetch на build.

Лицензия исходных графов/фабрик: **MIT, Copyright (c) 2026 Ulyanique**.
Полный notice сохранён рядом в [LICENSE](LICENSE), одинаковый у обеих лабораторий.
Подробные границы и результаты: [docs/MATERIAL_BRIDGE.md](../../../docs/MATERIAL_BRIDGE.md).
