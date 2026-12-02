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

## Партия 2

В эту поставку вошли **первые 12 гэгов по приоритету из `CODEX-POSES-2.md`**: 72 новых кадра, все серии по **6 кадров при 6 fps**, `seconds: 6`. Фолбэк 4/4 не использован. Остальные 10 сюжетов второй таблицы в этот PR не включены.

Первая партия, её кадры, маски, GIF и записи каталога сохранены без изменений. Код эфира, SQL, пульт и страница `gags.html` не изменялись. Кошек и реальных брендов в новых кадрах нет; уточка — резиновая игрушка.

Ключи созданы встроенным `image_gen` от исходного `Стас.png` и утверждённого `thinking.webp`. Остальные кадры — image edit ключей; отдельные исправления сделаны правками уже полученных кадров. Полные промпты, родители правок, источники и отклонённые варианты находятся в [gag-catalog.json](gag-catalog.json), записи второй партии имеют `batch: 2`. PNG-источники остаются по указанным локальным путям ImageGen, маски включены в `tools/gag-masks/<id>/`.

Исправлены преждевременное надевание каски и появление монеты, положение уточки на столе, ширина свитка в финале, взгляд через бинокль, цвет радужки в финале воздушной гитары и конфетти на носу. Неподвижные области берутся из ключа, границы областей движения заданы в каталоге. Для закрытых просветов между рукавами и корпусом заданы отдельные `backgroundRegions`; они не распространяются на реквизит. Экспорт использует `layered.finalize(..., matte_is_gray=True)` и WebP quality 80, 1920×1080 RGBA.

Собирать только эту партию: `python3 tv/tools/gags.py --batch 2`. Для точечной пересборки доступны повторяемые `--id` и `--frame`. Проверка только новых серий: `python3 tv/tools/verify-gags.py --batch 2`; отдельный отчёт — [gag-quality-report-batch-2.json](gag-quality-report-batch-2.json). Проверяются регистрация, число кадров/fps, alpha, размеры, вес, наличие масок и неизменность пикселей вне областей движения. GIF показывают те же кадры поверх студии `news.webp`; сюжетные серии имеют дополнительную паузу на финальной реакции.

| Гэг | Кадры / fps | when | loop | GIF |
|---|---|---|---|---|
| `sunglasses-deal` | 6 / 6 | hold, win | нет | ![sunglasses-deal](assets/previews/gags/sunglasses-deal.gif) |
| `rubber-duck` | 6 / 6 | hold, gap | нет | ![rubber-duck](assets/previews/gags/rubber-duck.gif) |
| `explain-scroll` | 6 / 6 | hold | нет | ![explain-scroll](assets/previews/gags/explain-scroll.gif) |
| `prod-helmet` | 6 / 6 | hold | нет | ![prod-helmet](assets/previews/gags/prod-helmet.gif) |
| `party-popper-fail` | 6 / 6 | hold, win | нет | ![party-popper-fail](assets/previews/gags/party-popper-fail.gif) |
| `magic-coin` | 6 / 6 | win | нет | ![magic-coin](assets/previews/gags/magic-coin.gif) |
| `air-guitar` | 6 / 6 | gap, win | нет | ![air-guitar](assets/previews/gags/air-guitar.gif) |
| `disco-point` | 6 / 6 | win, gap | да | ![disco-point](assets/previews/gags/disco-point.gif) |
| `binoculars` | 6 / 6 | hold | нет | ![binoculars](assets/previews/gags/binoculars.gif) |
| `glasses-over` | 6 / 6 | hold | нет | ![glasses-over](assets/previews/gags/glasses-over.gif) |
| `paper-plane` | 6 / 6 | gap | нет | ![paper-plane](assets/previews/gags/paper-plane.gif) |
| `juggle-mandarins` | 6 / 6 | gap | нет | ![juggle-mandarins](assets/previews/gags/juggle-mandarins.gif) |


Итоговая проверка второй партии: все 12 новых серий открыты на `http://127.0.0.1:4173/tv/gags.html`, предупреждений кадров — **0**. Проверены руки и реквизит, сходство лица, финальная мимика и края поверх студии, а также все кадры в покадровых контактных листах. Автопроверка `--batch 2`, синтаксические проверки Python/JS и `git diff --check` прошли. Новые WebP занимают **4 136 666 байт**, максимум на кадр — **74 274 байта**; все кадры меньше 250 КБ, комплект меньше 25 МБ.
