# Changelog

Все заметные изменения проекта документируются в этом файле в формате [Keep a Changelog](https://keepachangelog.com/ru/1.1.0/).

## [0.1.0] — 2026-12-03

### Added
- `AGENTS.md`: универсальный переиспользуемый стандарт максимальной модульности кода (MMS) и политика обновления workflows.
- `ARCHITECTURE.md`, `CONTRIBUTING.md`, `README.md`, `.gitignore`, `.editorconfig`, `.github/workflows-updates/ci.yml`.
- `src/engine/recolor.ts`: мгновенное обновление материалов и пересчёт массы без перестройки геометрии.
- `src/utils/urlState.ts`: чистый модуль парсинга и сериализации глубоких ссылок (`?part=...&p.*=...&m.*=...`).
- Автоматические тесты на базе Vitest (`expr`, `mesh`, `path2d`, `solids`, `thread`, `build`, `recolor`, `urlState`, `exporters`).
- Поддержка `toggle`-параметров, кнопки «Сброс» и «Ссылка», горячие клавиши вьюпорта (`1–4`, `R`, `W`, `X`), очистка поиска и сворачиваемые боковые панели.

### Changed
- Модульная декомпозиция `src/ui/Inspector.tsx` (выделены `ParamRow.tsx` и `BomTab.tsx`).
- Оптимизирована загрузка каталога в `src/catalog/index.ts` (убрано дублирование `?raw`-импортов в бандле).
