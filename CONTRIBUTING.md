# Руководство по контрибуции (CONTRIBUTING)

Спасибо за интерес к развитию **PARTGEN**! Перед внесением изменений ознакомьтесь со стандартом максимальной модульности в [`AGENTS.md`](./AGENTS.md).

## Как добавить новую деталь в каталог
1. При необходимости создайте таблицу стандарта в `src/catalog/tables/<name>.json`.
2. Добавьте описание детали или сборки в `src/catalog/parts/<id>.json` (см. формат в [`src/catalog/README.md`](./src/catalog/README.md)).
3. Проверьте геометрию всех типоразмеров командой:
   ```bash
   npm run test:catalog
   ```

## Как внести изменения в код
1. Следуйте границам слоёв (`catalog → engine → viewer/export → ui`), описанным в [`AGENTS.md`](./AGENTS.md) и [`ARCHITECTURE.md`](./ARCHITECTURE.md).
2. Покрывайте новую логику unit-тестами (`src/**/__tests__/*.test.ts`).
3. Перед открытием Pull Request убедитесь, что проходят все проверки:
   ```bash
   npm run typecheck
   npm test
   npm run build
   npm run test:catalog
   ```

## Соглашение по коммитам
Используйте краткие, осмысленные сообщения в повелительном наклонении (например: `Add ISO 4032 nut table`, `Extract URL state helper`).
