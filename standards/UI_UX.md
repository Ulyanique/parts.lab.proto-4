# lab.ui/1 — общий UI/UX профиль (candidate 0.1.0)

## 1. Основа и варианты

UI-профиль LABS задаёт общие роли для текущих и будущих участников.
Принятие каждым проектом проверяется отдельно, не следует из этого документа.
Общие **семантические роли**: workspace,
background/surface/text/muted/border/accent/on-accent/focus/error/warning/success.
Значения — в `ui.tokens.json`; `ui.tokens.css` генерируется, не редактируется вручную.
Тема MAY быть светлой или тёмной, но роли, состояния и клавиатурное поведение общие.
Предоставленные палитры — reference; dark tokens сами по себе **не означают**, что
proto-4 поддерживает переключение темы: в его UI ещё есть literal white classes.

- Spacing scale: 4 / 8 / 12 / 16 / 24 / 32 CSS px.
- Базовый desktop control 26 px, прямые границы; уплотнённые группы допустимы при
  сохранении читаемости и фокуса. Не растягивать нодовый редактор до UI каталога.
- Touch/coarse targets: минимум **44×44 CSS px**, включая icon-only controls.
  Для маленькой визуальной иконки увеличивать hit area. Inputs на compact — 16 px,
  чтобы мобильный браузер не делал внезапный zoom.
- Текст sans, числовые поля/размеры/код mono и tabular numbers. Базовые 12 px —
  плотная инженерная тема, не запрет zoom; доступность увеличения текста проверяется отдельно.
- Обычный текст SHOULD иметь контраст ≥4.5:1, большой ≥3:1; focus/границы значимых
  controls ≥3:1 относительно окружения. Не использовать muted/decorative border
  как единственный признак действия. Наш pale border пока требует отдельного аудита.
- Reduced-motion MUST убирать декоративные CSS transition/animation. Инерция камеры,
  авто-вращение и программные перелёты требуют отдельной проверки; выключенный CSS
  transition не является полным выполнением prefers-reduced-motion для WebGL.

## 2. Узнаваемый shell

Для текущих parts/material редакторов рекомендуемое расположение:
header (проект/глобальные действия), слева библиотека/каталог,
центр workspace/viewport, справа inspector свойств выделения. Для material lab
node graph — дополнительная рабочая область, не замена доступной навигации.

Рекомендуемый compact breakpoint — **1024 px** (включая 1024 — desktop).
Другой breakpoint MAY быть объявлен в профиле из-за числа панелей, но MUST пройти
те же сценарии, не называться «тем же layout» без уточнения. В proto-4 TS query
берётся из tokens, CSS media breakpoint проверяется gate (CSS vars нельзя использовать
как обычные media query values). Tailwind lg также соответствует 1024.

На compact панели — modal drawers с понятными кнопками Library/Catalog и Inspector.
Открыто не более одной навигационной панели; background inert, viewport не сжимается
до непригодной ширины. Закрытие не сбрасывает desktop visibility preferences.
Ни resize, ни смена панели не должны пересоздавать WebGL renderer или терять выбор.
Использовать 100dvh, учитывать safe-area-inset-* и viewport-fit=cover; не класть
кнопки под системные вырезы/жесты. Проверка только эмулятором не заменяет устройство.

Базовая документация и инженерная терминология — русские; пользовательские строки
SHOULD быть готовы к локализации. Locale/числовой формат не меняет JSON и единицы:
запятая в локализованном отображении не превращает число JSON в строку.
Постепенно раскрывать сложность: основные параметры/действия видимы сразу,
диагностика и специальные настройки — во вкладках/секциях без скрытия ошибок.

## 3. Общие компоненты и состояния

| Компонент | Контракт |
|---|---|
| Button | native button, accessible name, type; disabled/pressed/expanded различимы, не только цветом |
| Field | label, единица отдельно от значения, min/max/step, связанная ошибка; slider имеет числовой ввод при точной настройке |
| Select/segments | видимое значение, keyboard navigation, одна семантика выбора; не превращать одиночный checkbox в tab |
| Search | понятная очистка, видимое empty state, Escape сначала отменяет локальное действие |
| Tabs | имя и выбранное состояние; полный ARIA tab pattern — если используются tab roles |
| Dialog/Drawer | accessible name, initial focus, trap Tab/Shift+Tab, Escape, backdrop, возврат фокуса |
| Status/error | ready/loading/stale/failed явно различаются, role=status/alert по смыслу; есть retry/recovery |
| Tooltip/help | пояснение не является единственным label, доступно без hover/touch; shortcut map видима |

Не перехватывать browser zoom, системные Ctrl/Cmd+C/V/Z в текстовом поле и редакторе.
Глобальные handlers игнорируют input/textarea/select/contenteditable и активный modal.
Focus ring не скрывать ради внешнего вида. Если в dialog нет focusable descendants,
фокус остаётся на контейнере; возврат на trigger или безопасную логичную замену.

## 4. Keyboard и указатели

Общие действия SHOULD иметь единые имена, даже если legacy hotkey ещё отличается:

| Action ID | Рекомендуемая клавиша/поведение |
|---|---|
| help | ? вне текстового ввода |
| search.focus | / вне текстового ввода; поиск относится к активной библиотеке |
| dismiss | Escape: локальная операция → modal; без потери несохранённых данных |
| history.undo/redo | Ctrl/Cmd+Z / Ctrl/Cmd+Shift+Z, только если продукт действительно ведёт историю |
| selection.delete | Delete только в редактируемом graph, не удалять каталожный эталон |
| viewport.frame | Fit/Frame кнопка доступна мышью, touch и keyboard |

Parts viewport сохраняет текущие 1–4/O/B/W/X shortcuts. Graph editor имеет отдельный
контекст: W/X/B не должны одновременно менять node graph и 3D viewport. Горячие
клавиши camera ISO/Frame или R randomize **не навязываются** всем продуктам без
контекста и миграции; existing links/help обязательно остаются согласованы.

Viewport: drag rotate, secondary drag pan, wheel zoom; touch rotate/pinch/pan без
случайного page scroll. Эквиваленты Fit/View кнопками обязательны. Сетка/разрез/оси
не исчезают из управления только потому, что нет клавиатуры. При малом экране
допускается скрывать декоративные оси, но не единственный способ выбрать вид.

Node graph (если применим): выделение, перемещение, соединение, отмена невалидной связи и undo
имеют явные состояния. История и clipboard graph — отдельные capabilities; без
реализации не показывать активные пустые кнопки и не обещать keyboard accessibility
всего canvas по наличию только DOM toolbar.

## 5. Импорт/экспорт и сохранение

- Не заменять текущую модель/граф при ошибке import. Показывать конкретное место
  ошибки и возможность исправить/отменить. Destructive replace несохранённого требует
  подтверждения либо реальной undo-транзакции.
- Preview последнего успешного результата MAY оставаться, но MUST быть помечен stale.
  Export доступен только для текущего подтверждённого input key, включая async finish.
- Перед download указывать формат, единицы и существенные потери (STL materials,
  native graph vs PBR vs GLSL). Имя файла детерминировано и безопасно.
- Persistence schema versioned/namespaced; malformed storage не ломает запуск.
  Не перезаписывать материалы пользователя миграцией без сохранения исходника.

## 6. Приёмочные сценарии

Общий browser matrix: 320/390/768/1024/1440/2560 px, landscape, coarse desktop,
keyboard-only, dialog focus/Escape/backdrop/return, no horizontal overflow,
44 px targets, selection сохранён после resize, recoverable errors и stale export.
Дополнительно: text zoom, reduced motion, контраст, screen reader smoke; для graph
editor — node selection/connect/undo через доступные альтернативы, не только pointer.

**Proto-4: partial.** Уже проверяемые responsive/keyboard/dialog/viewport сценарии —
`scripts/browser/responsive.mjs`. В этой итерации tokens подключены в реальный CSS,
TS compact query использует источник tokens, CSS reduced-motion rule добавлено.
Browser gate дополнен computed tokens/reduced-motion checks. Полный WCAG, все ARIA
patterns, screen reader, WebGL reduced motion и text zoom пока не сертифицированы.
