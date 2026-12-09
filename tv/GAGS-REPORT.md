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

## Партия 3

Включено **27 серий** из 42 позиций, перечисленных в таблицах ТЗ. В заголовке ТЗ указано 37. Все включённые серии используют 6 кадров при 6 fps и 6 секунд показа.

Ключевые кадры созданы по фото «Стас.png» и утверждённому `thinking.webp`. Остальные кадры получены правками ключа. Для отдельных исправлений использованы уже отредактированные кадры. Области движения и происхождение кадров зафиксированы в [каталоге](gag-catalog.json), маски лежат в `tools/gag-masks/`. PNG-источники и рабочие выравнивания находятся по локальным путям из каталога, как у партий 1–2.

Гэги реагируют на эмоцию и момент выпуска. Ротация сохраняет общую историю. Сезонные гэги доступны по времени Кипра, включая обе граничные даты. Магазин может передать ID в `startGag("order", now, forcedId)`. Даты доступности применяются и к заказам.

| Гэг | Кадры / fps | when | loop | GIF |
|---|---|---|---|---|
| `piggy-bank-shake` | 6 / 6 | loss, bigloss | нет | [GIF](assets/previews/gags/piggy-bank-shake.gif) |
| `tissue-offer` | 6 / 6 | loss, bigloss | нет | [GIF](assets/previews/gags/tissue-offer.gif) |
| `facepalm-slow` | 6 / 6 | loss, bigloss | нет | [GIF](assets/previews/gags/facepalm-slow.gif) |
| `ctrl-z` | 6 / 6 | loss | нет | [GIF](assets/previews/gags/ctrl-z.gif) |
| `rain-cloud` | 6 / 6 | bigloss, broke | да | [GIF](assets/previews/gags/rain-cloud.gif) |
| `white-flag` | 6 / 6 | bigloss, broke | нет | [GIF](assets/previews/gags/white-flag.gif) |
| `empty-pockets` | 6 / 6 | broke | нет | [GIF](assets/previews/gags/empty-pockets.gif) |
| `pawn-watch` | 6 / 6 | broke | нет | [GIF](assets/previews/gags/pawn-watch.gif) |
| `sign-iou` | 6 / 6 | rescue | нет | [GIF](assets/previews/gags/sign-iou.gif) |
| `rollback-lever` | 6 / 6 | hold, loss | нет | [GIF](assets/previews/gags/rollback-lever.gif) |
| `confetti-cannon` | 6 / 6 | bigwin | нет | [GIF](assets/previews/gags/confetti-cannon.gif) |
| `trophy-kiss` | 6 / 6 | bigwin, breaking | нет | [GIF](assets/previews/gags/trophy-kiss.gif) |
| `cash-register` | 6 / 6 | win, bigwin | нет | [GIF](assets/previews/gags/cash-register.gif) |
| `victory-dance` | 6 / 6 | win, bigwin | да | [GIF](assets/previews/gags/victory-dance.gif) |
| `abacus` | 6 / 6 | think | нет | [GIF](assets/previews/gags/abacus.gif) |
| `coin-flip-think` | 6 / 6 | think | нет | [GIF](assets/previews/gags/coin-flip-think.gif) |
| `crystal-ball` | 6 / 6 | think | да | [GIF](assets/previews/gags/crystal-ball.gif) |
| `whiteboard-math` | 6 / 6 | think | нет | [GIF](assets/previews/gags/whiteboard-math.gif) |
| `santa-hat` | 6 / 6 | season, gap, hold (12-01…01-10) | нет | [GIF](assets/previews/gags/santa-hat.gif) |
| `buzzer` | 6 / 6 | quiz | нет | [GIF](assets/previews/gags/buzzer.gif) |
| `drumroll` | 6 / 6 | quiz | да | [GIF](assets/previews/gags/drumroll.gif) |
| `stopwatch` | 6 / 6 | challenge | нет | [GIF](assets/previews/gags/stopwatch.gif) |
| `breaking-papers` | 6 / 6 | breaking | нет | [GIF](assets/previews/gags/breaking-papers.gif) |
| `megaphone` | 6 / 6 | order | нет | [GIF](assets/previews/gags/megaphone.gif) |
| `alarm-clock` | 6 / 6 | morning | нет | [GIF](assets/previews/gags/alarm-clock.gif) |
| `briefcase-pack` | 6 / 6 | evening | нет | [GIF](assets/previews/gags/briefcase-pack.gif) |
| `tie-headband` | 6 / 6 | friday | нет | [GIF](assets/previews/gags/tie-headband.gif) |

### Проверки

Экспорт и `verify-gags.py --batch 3` прошли. Проверено 162 кадров WebP 1920×1080 с альфа-каналом, качество 80, максимум 100,900 байт на кадр и 10,916,208 байт суммарно. Проверены регистрация, fps, маски и фиксированные пиксели вне движущихся областей. См. [отчёт автопроверки](gag-quality-report-batch-3.json).

Контактные листы просмотрены. На `tv/gags.html` проверены студии `news`, `breaking` и `finance`, предупреждений `.bad` нет. В локальном `tv/?preview=1&broadcast=1` с тестовыми кадрами проверены проигрыш, банкротство, крупный выигрыш, раздумья, фонд спасения, вступление викторины и разбор ответа, срочная новость, объявление челленджа и заказ по ID. `npm test` прошёл, 69 тестов.

### Сюжеты вне партии

- `server-hug` — сюжет не дошёл до генерации кадров.
- `stress-ball` — есть ключевой кадр, серия движений не подготовлена.
- `meditation` — есть ключевой кадр, серия движений не подготовлена.
- `selfie` — сюжет не дошёл до генерации кадров.
- `mic-drop` — есть ключевой кадр, серия движений не подготовлена.
- `garland-tangle` — сюжет не дошёл до генерации кадров.
- `snow-globe` — есть ключевой кадр, серия движений не подготовлена.
- `receipt-long` — чек выходит и падает, но в финале генерация подменяла жест ногой движением руки или убирала действие.
- `champion-belt` — в кадрах с поясом над головой генерация меняла масштаб и положение ведущего.
- `sticky-notes` — уже приклеенные стикеры пропадали и возвращались в соседних кадрах.
- `envelope-open` — листок исчезал из руки и появлялся снова, из-за чего вскрытие конверта выглядело скачком.
- `deadlock-handshake` — есть ключевой кадр, серия движений не подготовлена.
- `replica-mirror` — сюжет не дошёл до генерации кадров.
- `index-cards` — есть ключевой кадр, серия движений не подготовлена.
- `vacuum-cleaner` — есть ключевой кадр, серия движений не подготовлена.


## Партия 4

Готовы **9 из 15 сюжетов**, 54 кадра: 6 кадров при 6 fps, `seconds: 6`. Сначала подготовлены сезонные `garland-tangle` и `snow-globe`: `when: season, gap`, доступность `12-01`…`01-10` включительно по существующим правилам эфира. Код контекстов в `show.js` не менялся.

Ключи созданы встроенным `image_gen` по исходному фото Стаса и утверждённому `thinking.webp`, дальнейшие кадры — правки ключей или уже удачных правок. Происхождение, промпты, родители правок, области движения и два отклонённых промежуточных кадра записаны в [каталоге](gag-catalog.json), `batch: 4`. Источники скопированы в локальный игнорируемый `.cache/gag-sources/`, маски включены в `tools/gag-masks/`. Экспорт: `python3 tv/tools/gags.py --batch 4`.

| Гэг | Кадры / fps | when | loop | GIF |
|---|---|---|---|---|
| `garland-tangle` | 6 / 6 | season, gap (12-01…01-10) | нет | [GIF](assets/previews/gags/garland-tangle.gif) |
| `snow-globe` | 6 / 6 | season, gap (12-01…01-10) | да | [GIF](assets/previews/gags/snow-globe.gif) |
| `server-hug` | 6 / 6 | gap | нет | [GIF](assets/previews/gags/server-hug.gif) |
| `selfie` | 6 / 6 | gap | нет | [GIF](assets/previews/gags/selfie.gif) |
| `replica-mirror` | 6 / 6 | hold | нет | [GIF](assets/previews/gags/replica-mirror.gif) |
| `receipt-long` | 6 / 6 | loss, bigloss | нет | [GIF](assets/previews/gags/receipt-long.gif) |
| `champion-belt` | 6 / 6 | bigwin | нет | [GIF](assets/previews/gags/champion-belt.gif) |
| `sticky-notes` | 6 / 6 | think, hold | нет | [GIF](assets/previews/gags/sticky-notes.gif) |
| `envelope-open` | 6 / 6 | quiz | нет | [GIF](assets/previews/gags/envelope-open.gif) |

### Упрощённые сюжеты и маски

- `receipt-long`: чек выходит из калькулятора, свисает за край стола; взгляд вниз и затем каменное лицо в камеру. Без ноги.
- `champion-belt`: пояс переносится с груди на плечо, затем грозный взгляд. Над головой не поднимается; корпус и камера сохраняют масштаб ключа. Ошибочный карман на промежуточной правке удалён.
- `sticky-notes`: после чистого ключа генеративных правок нет. `tools/sticky-notes.mjs` строит каждый следующий RGB-кадр из предыдущего, добавляя ровно один бумажный слой; 0 → 1 → 2 → 3 → 4 → 5 стикеров, последний на носу. Накопительные RGBA-слои сохранены в `tools/gag-layers/sticky-notes/`. `verify-gags.py` проверяет неизменность старых стикеров и всех пикселей вне нового слоя. Пересборка слоёв: `node tv/tools/sticky-notes.mjs` перед обычным экспортом.
- `envelope-open`: клапан вскрывается, ведущий заглядывает внутрь и поднимает брови. Листок не извлекается и не появляется отдельно.
- `snow-globe`: добавлены покадровые маски стекла `glassEllipses`, чтобы нейтральное матирование сохраняло полупрозрачную сферу и ободок. В селфи область движения руки расширена до нижнего края, чтобы пальцы из ключа не оставались на столе.
- `replica-mirror`: мимика отражения отстаёт на кадр: нейтрально → бровь ведущего → бровь отражения → прищур ведущего → прищур отражения. Отклонён первый финал, в котором отражение стало нейтральным; заменён правкой кадра 5.

### Что не добавлено

`stress-ball`, `meditation`, `mic-drop`, `deadlock-handshake`, `index-cards`, `vacuum-cleaner` **не начаты в этой партии**: в `main` нет ни файлов готовых ключей, ни их записей в каталоге. Источники партии 3 в каталоге указывают на недоступный в этом окружении `/workspace/scratch/e70ac3b36912/…`. Проверены репозиторий и доступные локальные исходники прошлых партий; нужные ключи не найдены. Запрошено расположение исходников. Ограничение «только серия движений» соблюдено: новые ключи для этих шести сюжетов не генерировались, попытки не имитировались. Для продолжения нужны оригинальные ключевые кадры.

Ключ `snow-globe` также отсутствовал локально; для приоритетного сезонного сюжета он восстановлен по исходному портрету и утверждённой позе, это отдельно отмечено в каталоге. Все четыре упрощённых сюжета включены; отказов после трёх попыток среди них нет.

### Магазин и проверки

Отдельная миграция [20261209090000_shop_gag_options_batch_4.sql](../supabase/migrations/20261209090000_shop_gag_options_batch_4.sql) дописывает **семь несезонных** вариантов в `svc-gag`, с русскими подписями. Уже существующие id, их подписи, порядок и остальные поля `meta` сохраняются. Миграция проверена на временной локальной PGlite-базе, в том числе повторным применением и частично заполненным набором. **К production не применялась**. CLI Supabase завершался с кодом 137 даже на `--help`; файл создан локально с последовательной меткой после предыдущей миграции.

`verify-gags.py --batch 4` прошёл: **54 кадра**, WebP 1920×1080 RGBA, quality 80, максимум **145,716 байт**, суммарно **4,026,926 байт**. Проверены регистрация, даты, fps, размеры, вес, маски, фиксированные области и накопление стикеров. [Отчёт](gag-quality-report-batch-4.json). Контактные листы всех девяти серий просмотрены поверх студии.

`npm test`: **73/73**. Версии импортов: `show.js?v=16`, `engine.js?v=27`; `tv/version.json`: `2026-12-08.5`. `python3 tv/tools/manifest.py`: 193 основных ресурсов, отсутствующих нет, плюс обновлённый список кадров гэгов.

В браузере на `tv/gags.html` проверены студии `news`, `breaking`, `finance`: все 68 карточек загрузились, включая девять новых, `.bad` — 0. Для проверки добавлен переключатель студии. Локальный `tv/?preview=1&broadcast=1` открыл изолированный эфир (`DRY RUN · $0`) с ведущим и текстом. Отдельно проверены все девять `forcedId`, обе включённые границы сезона и отсечение после 10 января; код контекстов не менялся.

Перед завершением в ветку включена актуальная `main` (`6cf17b5`): новые эмоции и лимиты магазина сохранены, `show.js` совпадает с main. После объединения `npm test` повторно прошёл (73/73), манифест пересобран для 193 основных ресурсов, версии подняты до show v16 / engine v27 / 2026-12-08.5. Миграция партии 4 расположена после `20261208100000_shop_limits_elite.sql`.

9 декабря перед слиянием PR #60 включена актуальная main (магазин, титулы и AI-шутки сохранены). Конфликты импортов разрешены на основе main, `show.js` не менялся. Финальные версии: show import v19, engine v32, `2026-12-09.1`. Миграция переименована на 9 декабря, после уже существующих миграций.

Итоговые проверки перед слиянием 9 декабря: `npm test` — **76/76**, `verify-gags.py --batch 4` — **54 кадра**, манифест — **193/193** основных ресурса.
