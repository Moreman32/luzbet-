# Новые гэги ведущего LuzBet TV

11 серий, 44 WebP-кадра 1920×1080 с alpha. Все серии используют разрешённый в ТЗ вариант: **4 кадра, 4 fps**, поскольку последовательные генеративные правки меняли детали лица и корпуса. `loop` и `when` соответствуют заданной таблице; `seconds: 6`. Животных в новых кадрах нет.

Каждый ключевой кадр сгенерирован встроенным `image_gen` по двум референсам: исходное фото Стаса и утверждённый `thinking.webp`. Остальные кадры — image edit ключевого, а не независимая генерация. Для устранения дрожания неподвижные области сохранены из ключевого кадра; движутся области рук, реквизита и нужной мимики. Исправлены финальные кадры шампанского и зевка.

Каталог источников, промптов, связей правок и масок: [gag-catalog.json](gag-catalog.json). Исходные PNG хранятся по путям ImageGen, как в `reaction-catalog.json`; подготовленные источники — в игнорируемом `.cache/gags/`. Маски включены в `tools/gag-masks/`.

Экспорт: `python3 tv/tools/gags.py` из корня. Матирование нейтрального серого с сохранением стола, затем существующий `layered.finalize(..., matte_is_gray=True)`, WebP quality 80. Изолированные кубики и капли пены сохраняются как отдельные компоненты. Пиксели вне областей движения берутся из ключевого кадра.

Проверки: `python3 tv/tools/verify-gags.py`, `node --check tv/show.js`, JSON, сравнение существующих 24 поз. На `http://127.0.0.1:4173/tv/gags.html` проверены все серии поверх студии, предупреждений `.bad` нет. Отчёт: [gag-quality-report.json](gag-quality-report.json).

Код эфира, страница проверки, SQL и пульт не изменялись.

| Гэг | when | loop | GIF |
|---|---|---|---|
| `money-fan` | hold, win | да | ![money-fan](assets/previews/gags/money-fan.gif) |
| `spinner` | hold, gap | да | ![spinner](assets/previews/gags/spinner.gif) |
| `cards-shuffle` | hold, gap | да | ![cards-shuffle](assets/previews/gags/cards-shuffle.gif) |
| `dice-throw` | hold | нет | ![dice-throw](assets/previews/gags/dice-throw.gif) |
| `chips-stack` | gap | нет | ![chips-stack](assets/previews/gags/chips-stack.gif) |
| `coffee-sip` | gap | нет | ![coffee-sip](assets/previews/gags/coffee-sip.gif) |
| `watch-check` | gap | да | ![watch-check](assets/previews/gags/watch-check.gif) |
| `champagne` | win | нет | ![champagne](assets/previews/gags/champagne.gif) |
| `calculator-tears` | loss | да | ![calculator-tears](assets/previews/gags/calculator-tears.gif) |
| `tie-adjust` | hold | нет | ![tie-adjust](assets/previews/gags/tie-adjust.gif) |
| `yawn` | gap | нет | ![yawn](assets/previews/gags/yawn.gif) |

