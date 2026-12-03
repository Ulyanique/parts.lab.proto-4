# Changelog

Все заметные изменения проекта документируются в этом файле в формате [Keep a Changelog](https://keepachangelog.com/ru/1.1.0/).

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
