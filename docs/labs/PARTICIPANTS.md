# LABS — участники и фактическое принятие

Редакция `labs.participants/1`, 2026-12-03. Это отдельный реестр **проектов LABS**,
не список зависимостей. Использование LABS не означает прохождения всех профилей.
Список открыт для новых доменов; отсутствие записи не исключает проект из экосистемы.

| Репозиторий | Подтверждённая область / источник | Статус и ограничения |
|---|---|---|
| [parts.lab.proto-4](https://github.com/Ulyanique/parts.lab.proto-4) | [LABS.md](../../LABS.md), [STANDARD](../../STANDARD.md), [manifest](../../standards/ecosystem.json); реализация `40338ce`, текущая ветка `arena/7dce8045-parts-lab-proto-4`, PR #2 | Локально использует LABS: candidate core, реализованный material envelope, partial UI/appearance bridge. 329 unit tests/36 suites и production browser PASS на указанной реализации; не вся экосистема и не сертификат |
| [parts.lab.proto-1](https://github.com/Ulyanique/parts.lab.proto-1) | Полученный из Drive пакет 0.1.0 README/FOUNDATION/UI-UX/INTEROPERABILITY/ROADMAP и PRACTICES прямо указывает proto-1 как автора/потребителя | Использует и развивает LABS docs по полученному свидетельству; его тесты здесь независимо не запускались. Текущий HEAD/adoption всех профилей не подтверждён этим обменом |
| [parts.lab.proto-2](https://github.com/Ulyanique/parts.lab.proto-2) | Известный участник, предыдущая сверка исходников `c5ca958513f77ba76997603d0f943855937695646ca08b5a`; подробности в [ADOPTION](../../standards/ADOPTION.md) | Источник решений; принятие именно нынешнего общего пакета LABS **не подтверждено** |
| [parts.lab.proto-3](https://github.com/Ulyanique/parts.lab.proto-3) | Известный участник, предыдущая сверка `cbe7fd779758e899ebea4b7f2ac72b50ca360b7e1f510f01`; более поздние snapshots отдельных профилей в ADOPTION/AGENTS | Источник parts-профилей; принятие нынешнего LABS-пакета и устранение всех расхождений **не подтверждено** |
| [mat.lab.proto-1](https://github.com/Ulyanique/mat.lab.proto-1) | Источник graph fixture на `d351d68d93c490b0ea5ca073cecd4c2a43628f3b`; [provenance](../../standards/fixtures/material-bridge/README.md) | Известная material-лаборатория LABS. CPU source compile и импорт constant subset проверены со стороны proto-4; это **не подтверждение adoption** общих профилей самой лабораторией |
| [mat.lab.proto-2](https://github.com/Ulyanique/mat.lab.proto-2) | Источник graph fixtures на `79c65b1ab0995e08988b07b76eeeb6216d785cd3`; [provenance](../../standards/fixtures/material-bridge/README.md) | Источник предложений и второй диалект графа; CPU validate/compile + partial import проверены в proto-4. Adoption общего пакета самой лабораторией **не подтверждено** |

Для новой записи: URL → роль/domain → профили и версии → статус **по каждому профилю**
→ commit/документ/evidence → проверяющий проект и дата → ограничения → следующий шаг.
Участник, источник полезного решения и подтверждённый adopter — разные признаки.
Для повышения статуса нужны evidence самого проекта, не только запись соседа.

Внешние Three.js, Manifold, Playwright, Sparticuz и Vitest не объявляются использующими
LABS: это инструменты LABS-проектов. См. [REPOSITORIES-USED.md](REPOSITORIES-USED.md),
[REPOSITORIES-CANDIDATES.md](REPOSITORIES-CANDIDATES.md) и [PROTO4-PRACTICES.md](PROTO4-PRACTICES.md).
Реестры отражают известное, не обещают инвентаризацию всех репозиториев владельца.
