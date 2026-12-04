# Changelog

Все заметные изменения проекта документируются в этом файле в формате [Keep a Changelog](https://keepachangelog.com/ru/1.1.0/).

## [Unreleased]

### Added
- Общий с proto-3 JSON Schema паспорта, стандарты с отношениями, notes и явный статус отсутствующей сверки для 26 записей.
- Offline `npm run audit`, строгий `--require-checked`, JSON metadata report и общий вход `npm run verify`.
- Аддитивный `passport` в JSON-экспорте; legacy string `standards` сохранён.
- Адаптивные Drawer-панели по подходу proto-3, общий native Modal с focus/Tab/Escape/backdrop.
- Production Chromium responsive-сценарий 320–2560 px, landscape, touch rotation/pinch и mobile STL.
- Регрессии изоляции каталогов и владения ресурсами; браузерные GPU plateau / Stage teardown/remount.
- Сверка proto-1…4 с зафиксированными SHA и планом совместимости (`docs/UNIFICATION.md`).
- Переносимые fixtures топологии, межкачественные регрессии и отчёт `parts.lab.geometry-report/v1`.
- Runtime-валидация JSON-песочницы (Ajv), проверка ссылок и ограничения размера/глубины данных.
- Ограничения выражений, `range`, повторений геометрии и резьбы.
- Браузерные регрессионные проверки production Worker и актуальности скачанного STL на `@sparticuz/chromium`.
- Документированные ограничения и текущий долг геометрии в `docs/RELIABILITY.md`.

### Fixed
- Паспорт и checked не наследуются между разными деталями и не сливаются с базовой отметкой при extends.
- JSON-редактор проверяет паспорт, один основной стандарт, дубликаты и календарную дату; legacy labels мигрируют без ложной эквивалентности.
- Узкие экраны больше не сжимаются фиксированными колонками; toolbar переносится, touch-цели от 44 px.
- Портретное кадрирование и resize учитывают меньшую сторону viewport, без пересоздания renderer.
- Favorites доступны без hover; desktop preferences не сбрасываются мобильными панелями.
- Удалён глобальный tableResolver: явный ExpressionContext не даёт каталогам влиять друг на друга.
- GPU-геометрия освобождается при смене модели; recolor сохраняет общие сетки, разные viewer изолированы.
- Явный lifecycle материалов/текстур, PMREM target/студии, теней и статической сцены; идемпотентный teardown.
- Восстановление модели и настроек при пересоздании Stage, очистка debug-ссылки при unmount.
- Общий индексный шов резьбы и схлопнувшиеся торцевые кольца внутренней резьбы.
- Закрытая CSG-геометрия на `manifold-3d` по порту из proto-3; ограниченная очистка Float32-результата и независимый повторный аудит.
- 551 конфигурация `draft` и 39 межкачественных регрессий проходят строгие проверки, включая нулевые площади и ориентацию.
- Заблокирован экспорт устаревшей модели и BOM/PNG после изменения входных данных или ошибки построения.
- Добавлены отмена и тайм-аут Worker, очистка ожидающих запросов и обработка ошибок обмена.
- Диагностика каталога больше не игнорирует открытые/неманифолдные рёбра и влияет на код завершения.

### Changed
- `test:catalog` — строгий режим; `test:catalog:report` — явно обозначенная диагностика.
  Исходный baseline давал 229 конфигураций с диагностикой из 551; после исправлений — 0.
- Удалены `three-bvh-csg`, `three-mesh-bvh` и устаревший repair T-стыков; CSG-ошибки больше не подменяются исходным телом.
- CI-шаблон сохраняет JSON-отчёты и проверяет межкачественные регрессии; ручная активация по-прежнему обязательна.

## [0.1.0] — 2026-12-03

### Added
- `AGENTS.md`: универсальный переиспользуемый стандарт максимальной модульности кода (MMS) и политика обновления workflows (`.github/workflows-updates/`).
- Документация и стандарты репозитория: `ARCHITECTURE.md`, `CONTRIBUTING.md`, `SECURITY.md`, `README.md`, `.gitignore`, `.editorconfig`, `.prettierrc`, `.github/workflows-updates/ci.yml`, `.github/ISSUE_TEMPLATE/` (`bug-report.md`, `new-part.md`).
- `src/engine/recolor.ts`: мгновенное обновление материалов и пересчёт массы без перестройки геометрии (CSG / резьбы).
- `src/export/filter.ts`: экспорт моделей с учётом видимости компонентов во вкладке «Состав» (BOM).
- `src/utils/urlState.ts`, `src/utils/format.ts`, `src/utils/search.ts`: чистые утилиты глубоких ссылок, форматирования и поиска.
- `src/ui/inspector/JsonTab.tsx`: интерактивная песочница JSON для редактирования и прототипирования деталей прямо в браузере.
- Поддержка `toggle`-параметров, кнопки «Сброс» и «Ссылка», горячие клавиши 3D-вьюпорта (`1–4`, `R`, `W`, `X`), очистка поиска и сворачиваемые боковые панели.
- Полный набор автоматических тестов на базе **Vitest** (14 файлов, 39 тестов): `expr`, `mesh`, `path2d`, `solids`, `thread`, `build`, `recolor`, `catalog`, `render`, `exporters`, `filter`, `urlState`, `format`, `search`, `cn`.

### Changed
- Модульная декомпозиция UI: выделены `Header.tsx`, `ViewportToolbar.tsx`, `ParamRow.tsx`, `BomTab.tsx`, `DimsTab.tsx`, `ExportBar.tsx`, `JsonTab.tsx`.
- Оптимизирована загрузка каталога в `src/catalog/index.ts` (убрано дублирование `?raw`-импортов в single-file бандле).
- `vite.config.ts`: добавлена поддержка `server.host` и `server.allowedHosts` для dev preview.
