# LuzBet TV

**Релиз 1 декабря 2026 — простой эфир.** Пульт: https://luzbet.lol/tv/admin/ · Телевизор: https://luzbet.lol/tv/?office=private (вход по паролю телевизора, с именами в Breaking) или https://luzbet.lol/tv/ (без имён).

- Ведущий выходит **каждый час** пн–пт 9:00–18:00 (Asia/Nicosia): заставка с названием шоу (8 с) → до 3 частей шутки. Каждая часть печатается как на пишущей машинке, висит 5 минут, медленно гаснет, минута паузы (ведущий дурачится, «Продолжение через 0:59»), затем следующая часть. Между выпусками — статистика.
- **Breaking News**: раунд с |выплата − ставка| ≥ 2 000 ЛК за последние 30 минут → красная заставка, имя (только office=private), сумма, шутка и анимированный повтор раунда, 10 минут. Прерванный выпуск продолжается с того же места.
- Шутки пишет нейросеть (OpenRouter, модель выбирается в пульте), автопроверка длины/повторов/упоминаний сотрудников и автоодобрение. Нет запаса — берётся одна из 74 авторских шуток.
- Код: `show.js` (эфир), `show-replay.js` (повтор), `show.css`, `admin/panel.js` (пульт), `supabase/functions/tv-show` (генерация), миграция `20261130020000_tv_simple_show.sql`, откат `supabase/rollback/tv_simple_show.sql`.
- Кошек (Бусинку) пока не показываем: отключены в гэгах, генерации и библиотеке. Новые позы/гэги ведущего: [CODEX-POSES.md](CODEX-POSES.md), проверка — `/tv/gags.html`.
- Старый режиссёрский центр (Universe, AI Lab, Редакция) не удалён и доступен по прямой ссылке `/tv/admin/advanced.html`, в эфире не участвует.

---


[TV Master Spec](TV-MASTER-SPEC.md) · [TV Roadmap](ROADMAP.md) · [Broadcast Engine](admin/BROADCAST-ENGINE.md)

Этап 14: обычная новость показывается целиком 10–15 минут. Офисный запуск упрощён: один вход на /tv/?office=1, автоматическое подключение и бесплатный эфир одной кнопкой. Backend развёрнут; платный AI и автоматическая AI-публикация выключены. Статусы реализации и проверки — в Master Spec/Roadmap.


Live television at `/tv/`: read-only analytics, fictional newsroom stories, and authorized office-only reconstructions of recorded outcomes.

- `/tv/` — anonymous broadcast.
- `/tv/` and legacy `/tv/?office=1` — public news and anonymous statistics, no login.
- `/tv/?office=private` — personalized pages only for a signed-in allowlisted office viewer.
- `/tv/?office=1&preview=1` — preview controls, with identical authorization requirements.

The dashboard rotates every 25 seconds within the existing 8-minute analytical break. News and Replay Engine retain their established timing. No balance, ledger, game mathematics, RNG, RTP or winner-selection changes are made.

See [TV-STATS.md](TV-STATS.md) for API, data provenance, financial limitations, authorization and validation. Presenter assets and newsroom appearance are documented in [ASSETS_README.md](ASSETS_README.md).

Run analytics tests with `node --test tests/tv/*.test.mjs`. Serve the repository with `python3 -m http.server 4173 --bind 127.0.0.1` to preview against the live read-only API. Stress fixtures are available using `python3 tests/tv/preview-server.py`; they are local and explicitly fictional.
- При каждом изменении ТВ поднимайте tv/version.json — телевизоры перезагрузятся сами в паузе между выпусками.
