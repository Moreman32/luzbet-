// LuzBet TV — простой эфир: генерация шуток, автопроверка, выбор модели, тест.
// Ключ нейросети (TV_AI_OPENROUTER_KEY) живёт только на сервере.
import { createClient } from "npm:@supabase/supabase-js@2.116.0";
import { corsHeaders, json, readJson, env } from "../_shared/http.ts";

const PROGRAMS = ["news", "times", "finance", "science", "weather", "investigation", "court", "shopping", "awards", "sport", "evening"];
const service = () => createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false, autoRefreshToken: false } });

const SYSTEM = `Ты — лучший автор шуток для офисного телевизора LuzBet TV. Зрители — DBA и бэкенд-разработчики (MySQL, хранимые процедуры, репликация мастер-мастер, InnoDB, дедлоки, EXPLAIN, индексы, бэкапы, ClickHouse, Greenplum, PMM, Zabbix, ночные дежурства, релизы, совещания, дедлайны). Ведущий — невозмутимый телеведущий, сообщает чушь с каменным лицом.
Твоя цель — чтобы офис реально засмеялся вслух. В эфир идут ТОЛЬКО известные классические анекдоты, чуть переделанные под MySQL: зритель должен узнать оригинал с первой фразы, а в панчлайне — свою боль DBA. Канцелярит, «министерства», «ведомства», объяснение шутки, мораль — нет. Шутки «из жизни отдела» без оригинального анекдота — нельзя.
Главное правило: технические термины должны УСИЛИВАТЬ шутку, а не заменять её. Проверка: мысленно убери все термины — если от анекдота не осталось смешной задумки, шутки нет. Один-два точных термина в нужном месте лучше пяти. Термин должен быть технически верным. Длина — как у оригинала, а лучше короче; кульминация — последней репликой.
Хорошо (оригинал «Присаживайтесь оба»): «— Доктор, у меня раздвоение личности. — Кто из вас настоящий? — Оба. У нас Master-Master.»
Хорошо: «— Доктор, у меня раздвоение личности. — И давно? — С тех пор как нас перевели на Master-Master. — А между собой вы разговариваете? — Нет, репликация упала.»
Плохо: «Доктор, у меня раздвоение личности, в мастер-мастер репликации уже третий месяц конфликт записей. Оба узла пишут в одну строку, auto_increment на каждом свой… Присаживайтесь оба. У обоих Last_Errno 1032.» — термины свалены в кучу, кульминации нет, ошибка 1032 тут не к месту.
Нельзя: политика, реальные страны и политики, реальные компании, пошлость, мат, кошки и коты, насмешки над внешностью, здоровьем, семьёй, деньгами или проигрышами людей.
Шутка показывается целиком на одном экране 5 минут: части печатаются строка за строкой, поэтому 2–3 короткие части — подводка, (развитие), панчлайн последней строкой. Каждая часть — одно-два предложения, 30–150 символов, вся шутка — не длиннее 380 символов. Чем короче и точнее, тем смешнее.
Ответ — только JSON без пояснений.`;

const KIND: Record<string, string> = {
  anekdot: `Тип: КЛАССИЧЕСКИЙ АНЕКДОТ ПОД MySQL (единственный разрешённый тип). Возьми известный классический анекдот, который знает каждый (Штирлиц, Вовочка, Чапаев и Петька, армянское радио, «приходит мужик к врачу», «встречаются два…», Шерлок Холмс и Ватсон, золотая рыбка, неуловимый Джо, «купи батон, а если будут яйца…», тестировщик в баре и т.п.) и ЧУТЬ переделай его под MySQL: сохрани узнаваемую завязку, героев и механику панчлайна оригинала, а детали замени на MySQL/InnoDB/репликацию/бэкапы. Чем ближе к оригиналу и чем точнее MySQL-деталь в панчлайне — тем лучше. Не придумывай новые сюжеты и не бери от анекдота только начало («встречаются два…», «приходит мужик…») — переделывай весь анекдот целиком, с его настоящим панчлайном. Панчлайн оставь на том же месте и той же формы, что в оригинале, только с MySQL-деталью. Детали MySQL на выбор (можно свои): {TOPICS}.`,
};

// Детали MySQL, которые модель подставляет в классические анекдоты.
const MYSQL_TOPICS = [
  "Seconds_Behind_Master показывает 0, а реплика на самом деле стоит", "utf8 без mb4 и эмодзи в имени клиента", "gap lock на пустом диапазоне",
  "дедлок, который InnoDB честно откатил, а виноватым назначили DBA", "Waiting for table metadata lock из-за одной забытой транзакции",
  "ALTER TABLE на 300 ГБ в рабочее время", "pt-online-schema-change и триггеры", "gh-ost и cut-over в самый неподходящий момент",
  "SELECT * из таблицы на миллиард строк", "LIMIT без ORDER BY и «раньше же работало»", "NULL = NULL возвращает NULL", "ONLY_FULL_GROUP_BY",
  "EXPLAIN: type ALL, Using temporary; Using filesort", "индекс на колонке с двумя значениями", "ORM и N+1 запросов",
  "auto_increment_offset в мастер-мастер и дыры в id", "split brain в мастер-мастере", "errant GTID-транзакция на реплике",
  "binlog съел весь диск", "innodb_buffer_pool_size по умолчанию на проде", "innodb_flush_log_at_trx_commit=2 «для скорости»",
  "mysqldump с прода в полдень", "бэкап, который ни разу не восстанавливали", "DELETE без WHERE и транзакция без COMMIT",
  "хранимая процедура на две тысячи строк с курсорами", "long_query_time = 10 и «медленных запросов нет»", "дата 0000-00-00",
  "часовые пояса и NOW() на разных серверах", "ENUM, в который надо добавить значение", "ibdata1, который только растёт",
  "purge lag и history list length", "кэш запросов, которого больше нет", "ClickHouse против MySQL на ретроспективе",
];
// Оригиналы классических анекдотов: модель получает 5 случайных и переделывает именно их.
const CLASSICS: [string, string][] = [
  ["Штирлиц и двоеточие", "Штирлиц долго смотрел в одну точку. Потом в другую. «Двоеточие», — догадался Штирлиц."],
  ["Штирлиц и холодильник", "Штирлиц открыл дверь — зажёгся свет. Закрыл — свет погас. «Холодильник», — догадался Штирлиц."],
  ["Штирлиц и осьминог", "В дверь постучали восемь раз. «Осьминог», — догадался Штирлиц."],
  ["Штирлиц и последняя фраза", "Штирлиц знал, что в разговоре запоминается последняя фраза. Поэтому уходя он сказал: «Хорошая сегодня погода»."],
  ["Штирлиц над картой", "Штирлиц склонился над картой. Его выдавали уши."],
  ["Чапаев и приборы", "Чапаев и Петька летят на самолёте. «Петька, приборы!» — «Двести!» — «Что двести?» — «А что приборы?»"],
  ["Чапаев и мировая революция", "«Василий Иваныч, а армией командовать сможешь?» — «Смогу». — «А мировой революцией?» — «Нет, Петька, языков не знаю»."],
  ["Сломанный палец", "Мужик у врача: «Нажимаю сюда — болит, сюда — болит, везде болит». Доктор: «У вас палец сломан»."],
  ["Меня все игнорируют", "«Доктор, меня все игнорируют». — «Следующий!»"],
  ["Провалы в памяти", "«Доктор, у меня провалы в памяти». — «И давно?» — «Что давно?»"],
  ["Раздвоение личности", "«Доктор, у меня раздвоение личности». — «Присаживайтесь оба»."],
  ["Батон и яйца", "Жена программисту: «Купи батон, а если будут яйца — возьми десяток». Он приносит десять батонов: «Яйца были»."],
  ["Вовочка и местоимения", "«Вовочка, назови два местоимения». — «Кто, я?» — «Правильно, садись, пять»."],
  ["Осторожно, школа", "«Вовочка, почему опоздал?» — «Там знак: „Осторожно, школа“. Я и шёл осторожно»."],
  ["Армянское радио", "Армянское радио спрашивают: можно ли …? Отвечаем: можно, но …"],
  ["Неуловимый Джо", "«Почему Джо неуловимый?» — «Потому что его никто не может поймать». — «Почему?» — «Да кому он нужен»."],
  ["Золотая рыбка и мост", "Мужик просит рыбку: «Мост до Гавайев». — «Сложно, давай другое». — «Хочу понимать женщин». — «Тебе мост в две полосы или в четыре?»"],
  ["Холмс и палатка", "Холмс и Ватсон в палатке. «Ватсон, что вы видите?» — «Звёзды…» — «Ватсон, у нас украли палатку»."],
  ["Собака Счастливчик", "«Пропала собака: без хвоста, хромает, один глаз не видит, ухо порвано. Откликается на кличку Счастливчик»."],
  ["Улитка в баре", "Бармен вышвырнул улитку. Через год она возвращается: «Ну и зачем ты это сделал?»"],
  ["Улитку ограбили черепахи", "Улитку ограбили две черепахи. «Опишите их». — «Не знаю, всё произошло так быстро»."],
  ["А сколько надо?", "Сколько будет дважды два? Математик: «Четыре». Бухгалтер закрывает дверь и шёпотом: «А сколько надо?»"],
  ["Стакан наполовину", "Оптимист видит стакан наполовину полным, пессимист — наполовину пустым, инженер — что стакан в два раза больше нужного."],
  ["Два стакана у кровати", "Перед сном ставит два стакана: с водой — если захочет пить, пустой — если не захочет."],
  ["Ещё и дома спишь", "«Почему опоздал?» — «Проспал». — «Ты что, ещё и дома спишь?!»"],
  ["Паранойя в библиотеке", "«Мне книгу про паранойю». Библиотекарь шёпотом: «Она у вас за спиной»."],
  ["Выйти и зайти", "Машина заглохла. Физик: «Зажигание». Химик: «Бензин». Программист: «Давайте все выйдем и снова зайдём»."],
  ["Ёжик в тумане", "Ёжик шёл в тумане и наткнулся на кого-то большого. «Лошадка!» — обрадовался ёжик."],
  ["Письмо Деду Морозу", "Мальчик пишет Деду Морозу: «Хочу велосипед и чтобы папа приходил с работы вовремя»."],
  ["Работает — не трогай", "Сын: «Папа, почему солнце встаёт на востоке?» Папа-программист: «Работает? Вот и не трогай»."],
  ["Начинай волноваться", "Телеграмма Рабиновичу: «Начинай волноваться. Подробности письмом»."],
  ["Оптимист и пессимист", "Пессимист: «Хуже уже не будет». Оптимист: «Будет, будет!»"],
  ["Купил мужик шляпу", "Купил мужик шляпу. А она ему как раз."],
  ["Мюнхгаузен и болото", "Мюнхгаузен вытащил себя из болота за волосы."],
  ["Зато быстро", "«Ваша сильная сторона?» — «Быстро считаю». — «37 на 29?» — «Сорок два». — «Неправильно». — «Зато быстро»."],
  ["Тестировщик в баре", "Тестировщик заказывает 0 кружек, −1 кружку, 99999 кружек и ящерицу. Бар выдержал. Первый посетитель спросил, где туалет, — бар сгорел."],
];
function pickClassics() {
  return [...CLASSICS].sort(() => Math.random() - 0.5).slice(0, 5).map(([n, t], i) => `${i + 1}. «${n}»: ${t}`).join("\n");
}
function pickTopics() { return [...MYSQL_TOPICS].sort(() => Math.random() - 0.5).slice(0, 8).join("; "); }

function userPrompt(ctx: any) {
  const s = ctx.settings || {};
  // Только классические анекдоты под MySQL — независимо от того, какой тип прислала база.
  const kind = KIND.anekdot.replace("{TOPICS}", pickTopics());
  const lines = [
    kind,
    `Переделай под MySQL ИМЕННО эти пять классических анекдотов — по одному на шутку, в поле original укажи название из кавычек:\n${pickClassics()}`,
    s.style ? `Пожелание владельца эфира: ${String(s.style).slice(0, 500)}` : "",
    ctx.liked?.length ? `Эти шутки зрителям понравились — ориентируйся на такой уровень и юмор (не повторяй их):\n${ctx.liked.map((j: any) => "— " + j.headline + ": " + j.parts.join(" / ")).join("\n")}` : "",
    ctx.disliked?.length ? `Эти не понравились — так не надо: ${ctx.disliked.join(" | ")}` : "",
    ctx.recent?.length ? `Уже были сюжеты (не повторяй): ${ctx.recent.slice(0, 30).join(" | ")}` : "",
    `Напиши 5 РАЗНЫХ шуток. Формат ответа:
{"jokes":[{"original":"какой классический анекдот переделан, 2–6 слов (например: «Штирлиц и холодильник»)","show_title":"смешное название передачи, 2–4 слова, до 30 символов","program":"одно из: ${PROGRAMS.join(", ")}","headline":"заголовок до 60 символов, не раскрывает панчлайн","parts":["подводка","развитие (можно без него)","панчлайн"]}, …]}
Без слов длиннее 30 букв.`,
  ];
  return lines.filter(Boolean).join("\n\n");
}

const EDITOR = `Ты — строгий редактор юмора офисного ТВ для команды DBA. Тебе дают пронумерованные шутки; у каждой указан оригинальный анекдот. Оцени каждую от 1 до 10: засмеётся ли офис вслух. Проверь по порядку: 1) убери мысленно все технические термины — если смешной задумки не осталось, ставь не выше 3; 2) панчлайн оригинала сохранён и стоит последней репликой, а не утоплен в объяснениях — иначе не выше 4; 3) термины технически верны и к месту — неверный или лишний термин минус 3; 4) коротко, без нагромождения терминов. Будь строг: средняя шутка — 5, в эфир идёт только 7 и выше. Ответ — только JSON: {"scores":[оценка для 1, для 2, …]}.`;

function parseJokes(text: string) {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw Error("Модель вернула не JSON");
  const j = JSON.parse(m[0]);
  const list = Array.isArray(j.jokes) ? j.jokes : [j];
  return list.slice(0, 6).map((x: any) => ({
    original: String(x.original || "").trim().slice(0, 80),
    show_title: String(x.show_title || "").trim(),
    program: PROGRAMS.includes(x.program) ? x.program : "news",
    headline: String(x.headline || "").trim(),
    parts: Array.isArray(x.parts) ? x.parts.map((y: unknown) => String(y).trim()).filter(Boolean).slice(0, 3) : [],
  }));
}

async function callModel(s: any, system: string, user: string, maxTokens = 2600) {
  const key = Deno.env.get("TV_AI_OPENROUTER_KEY");
  if (!key) throw Error("Не задан ключ TV_AI_OPENROUTER_KEY");
  const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json", "HTTP-Referer": "https://luzbet.lol", "X-Title": "LuzBet TV" },
    body: JSON.stringify({
      model: s.model,
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
      max_tokens: maxTokens,
      temperature: system === EDITOR || system === BREAKING_EDITOR ? 0.2 : 1,
      response_format: { type: "json_object" },
      usage: { include: true },
      reasoning: { enabled: false },
    }),
    signal: AbortSignal.timeout(45000),
  });
  const data: any = await r.json().catch(() => ({}));
  if (!r.ok) throw Error("Нейросеть ответила ошибкой " + r.status + (data?.error?.message ? ": " + String(data.error.message).slice(0, 160) : ""));
  const u = data.usage || {};
  const cost = Number.isFinite(u.cost)
    ? u.cost
    : ((u.prompt_tokens || 0) * Number(s.input_price) + (u.completion_tokens || 0) * Number(s.output_price)) / 1e6;
  return { text: String(data.choices?.[0]?.message?.content || ""), cost };
}

// Генерация: 5 вариантов → редактор сортирует → в очередь первый, прошедший автопроверку.
async function generate(db: any) {
  const { data: ctx, error } = await db.rpc("svc_tv_show_context");
  if (error) throw Error("context_unavailable");
  const s = ctx.settings;
  if (Number(ctx.spent_today) >= Number(s.daily_budget)) return { ok: false, error: "Дневной бюджет исчерпан" };
  let cost = 0, jokes: any[] = [];
  try {
    const call = await callModel(s, SYSTEM, userPrompt(ctx));
    cost += call.cost;
    // Без указанного оригинала это не переделка классики — в эфир не берём.
    jokes = parseJokes(call.text).filter((j: any) => j.parts.length && j.original.length >= 3);
    if (!jokes.length) throw Error("Пустой ответ модели");
  } catch (e) {
    await db.rpc("svc_tv_show_fail", { p_model: s.model, p_cost: cost, p_error: String((e as Error).message) });
    return { ok: false, error: String((e as Error).message) };
  }
  let order = jokes.map((_, i) => i);
  if (jokes.length > 1) {
    try {
      const list = jokes.map((j, i) => `${i + 1}. [оригинал: ${j.original}] ${j.headline}\n${j.parts.join("\n")}`).join("\n\n");
      const ed = await callModel(s, EDITOR, list, 300);
      cost += ed.cost;
      const m = ed.text.match(/\{[\s\S]*\}/);
      const scores: number[] = m ? (JSON.parse(m[0]).scores || []).map(Number) : [];
      // В эфир — только то, что редактор оценил на 7+; если не прошло ничего, ничего и не берём (эфир возьмёт резерв).
      if (scores.length === jokes.length) order = order.filter((i) => scores[i] >= 7).sort((a, b) => scores[b] - scores[a]);
    } catch { /* без редактора — в исходном порядке */ }
  }
  if (!order.length) {
    // Стоимость вызова должна попасть в журнал, иначе дневной бюджет её не увидит.
    await db.rpc("svc_tv_show_fail", { p_model: s.model, p_cost: cost, p_error: "Редактор забраковал все варианты" });
    return { ok: false, error: "Редактор забраковал все варианты" };
  }
  let last: any = { ok: false, error: "нет вариантов" };
  for (const [i, idx] of order.entries()) {
    const { original: _original, ...joke } = jokes[idx];
    const ing = await db.rpc("svc_tv_show_ingest", { p: { ...joke, kind: "anekdot", person_id: null, model: s.model, cost: i === 0 ? cost : 0 } });
    last = ing.error ? { ok: false, error: "Ошибка записи" } : { ...ing.data, joke: { ...joke, kind: "anekdot", original: jokes[idx].original } };
    if (last.ok) return last;
  }
  return last;
}

// Срочные новости: запас смешных фраз по играм (выигрыш/проигрыш). Сумму и игру подставляет база.
const BREAKING = `Ты пишешь короткие смешные реплики для срочных новостей офисного телевизора LuzBet TV. Зрители — DBA и бэкенд-разработчики (MySQL, репликация, InnoDB, дедлоки, EXPLAIN, индексы, бэкапы, релизы в пятницу, дежурства, совещания, джуны). LuzBet — шуточная офисная букмекерская контора на виртуальных монетах ЛК.
Перед твоей репликой диктор уже сказал факт: «В игре «<игра>» выиграно/проиграно <сумма> ЛК.» Твоя реплика — одна смешная деталь с поворотом в конце.
Кто есть кто: ВЫИГРЫШ игрока — контора теряет деньги и паникует. ПРОИГРЫШ игрока — контора заработала, а у игрока просто не сложилось.
Три вида реплик, примерно поровну и вперемешку:
А) ГЕРОЙ — дружеская ирония над РЕШЕНИЯМИ игрока: самоуверенность, «у меня стратегия», интуиция, приметы, «последняя ставка», «я так и знал», совет коллег, который не послушали. Героя обозначай ровно один раз словом {кто} (именительный падеж, лучше в начале предложения) — на экран подставится имя, а это может быть и мужчина, и женщина: глаголы при {кто} только в настоящем или будущем времени («ставит», «объясняет», «верит»), никаких «поставил/поставила», «уверен/уверена», «сам/сама». Никогда не шути про внешность, здоровье, семью, деньги в жизни и ум человека — только про его решения в этой игре.
Б) КЛАССИКА — коротко переделанный известный анекдот, поговорка, крылатая фраза из советского кино или мем (Штирлиц, Вовочка, армянское радио, «встречаются два…», «кто не рискует…», «бриллиантовая рука», «Иван Васильевич» и т.п.) так, чтобы узнавался оригинал, а панчлайн был про эту игру или про DBA. Здесь можно до 140 символов. Без {кто}.
В) ИГРА И MySQL — конкретная деталь игры, столкнувшаяся с MySQL и жизнью DBA: Seconds_Behind_Master, дедлок, gap lock, EXPLAIN с full scan, utf8mb4, DELETE без WHERE, ALTER на проде, бэкап без проверки, реплика отстала, binlog, буферный пул. Без {кто}.
Как писать: 1) возьми конкретную деталь игры (шарик, зеро, дилер, туз, ракета, иксы, мина, клетка, кубик, грань, лошадь, финиш, барабан, вишенка, лунка, карта) и столкни её с айтишной или офисной реальностью; 2) последние 2–4 слова — неожиданный поворот; 3) коротко: 40–110 символов (классика — до 140), разговорно, без канцелярита и без объяснения шутки.
Хорошо: «{кто} ставит всё на интуицию. Интуиция берёт отгул.» / «{кто} пятый раз объясняет коллегам стратегию. Ракета снова не слушает.» / «Лошадь честно бежала до последнего. Последней.» / «Ракета улетела так высоко, что её добавили в мониторинг как новый пик нагрузки.» / «Кубик выпал гранью, которую никто не индексировал.» / «Штирлиц поставил на зеро. Зеро поставило на Штирлица.» / «Армянское радио спрашивают: можно ли обыграть рулетку? Отвечаем: можно, но только на тестовом стенде.» / «Дилер вытянул 21 и сделал вид, что так и было в ТЗ.»
Плохо: длинные рассуждения, «касса пересчитала/паникует/ищет» в каждой фразе, начало с «Касса», общие слова про отчёты и руководство.
Слово «касса» — не больше чем в одной фразе из пяти. Фразы не начинаются одинаково и не повторяют идеи.
Нельзя: настоящие имена людей (только {кто}), числа больше 99, политика, реальные компании, пошлость, мат, кошки и коты, злые насмешки над человеком.
Ответ — только JSON.`;

const BREAKING_EDITOR = `Ты — строгий редактор юмора офисного ТВ для DBA. Тебе дают пронумерованные реплики для срочных новостей. Оцени каждую от 1 до 10: смешно ли вслух, есть ли неожиданный поворот в конце, коротко ли, нет ли путаницы (при ПРОИГРЫШЕ игрока контора в плюсе), нет ли канцелярита; если при {кто} глагол в прошедшем времени или с родовым окончанием — ставь 1; злая насмешка над человеком — ставь 1. Ответ — только JSON: {"scores":[оценка для 1, для 2, …]}.`;

async function refillBreaking(db: any) {
  const { data: ctx, error } = await db.rpc("svc_tv_breaking_context");
  if (error || !ctx) return "context_unavailable";
  const s = ctx.settings;
  if (!s?.auto_generate) return "off";
  if (!ctx.need?.length) return "full";
  if (Number(ctx.spent_today) >= Number(s.daily_budget)) return "budget";
  const buckets = ctx.need.slice(0, 4);
  const user = [
    `Напиши по 8 реплик для каждой ситуации:\n${buckets.map((b: any, i: number) => `${i + 1}. игра «${b.name}» (код ${b.game}), ${b.win ? "игрок крупно ВЫИГРАЛ (контора в минусе)" : "игрок крупно ПРОИГРАЛ (контора в плюсе)"}`).join("\n")}`,
    ctx.recent?.length ? `Такие реплики уже были — не повторяй идеи и формулировки:\n${ctx.recent.slice(0, 40).map((l: string) => "— " + l).join("\n")}` : "",
    `Формат: {"lines":[{"game":"код игры","win":true|false,"text":"реплика"}, …]}`,
  ].filter(Boolean).join("\n\n");
  let cost = 0;
  try {
    const call = await callModel(s, BREAKING, user, 3000);
    cost = call.cost;
    const m = call.text.match(/\{[\s\S]*\}/);
    if (!m) throw Error("Модель вернула не JSON");
    let lines = (JSON.parse(m[0]).lines || []).filter((x: any) => x && typeof x.text === "string" && x.text.trim().length >= 10);
    // Редактор: оценки 1–10, в эфир — не больше 5 лучших на ситуацию с оценкой от 7.
    try {
      const list = lines.map((x: any, i: number) => `${i + 1}. [${x.win ? "выигрыш" : "проигрыш"}, ${x.game}] ${x.text}`).join("\n");
      const ed = await callModel(s, BREAKING_EDITOR, list, 400);
      cost += ed.cost;
      const em = ed.text.match(/\{[\s\S]*\}/);
      const scores: number[] = em ? (JSON.parse(em[0]).scores || []).map(Number) : [];
      if (scores.length === lines.length) {
        const ranked = lines.map((x: any, i: number) => ({ ...x, score: scores[i] })).filter((x: any) => x.score >= 7).sort((a: any, b: any) => b.score - a.score);
        const per = new Map<string, number>();
        lines = ranked.filter((x: any) => { const k = x.game + ":" + x.win; const n = per.get(k) || 0; per.set(k, n + 1); return n < 5; });
      }
    } catch { /* без редактора — как есть */ }
    const r = await db.rpc("svc_tv_breaking_ingest", { p: { model: s.model, cost, lines } });
    return r.error ? "ingest_error" : "breaking+" + r.data?.added;
  } catch (e) {
    await db.rpc("svc_tv_show_fail", { p_model: s.model, p_cost: cost, p_error: "Срочные: " + String((e as Error).message) });
    return String((e as Error).message);
  }
}

async function withJokes(db: any, st: any) {
  if (!st || !st.settings) return st;
  const j = await db.rpc("rpc_tv_show_jokes");
  return j.error ? st : { ...st, jokes: j.data };
}

const loginHits = new Map<string, { at: number; n: number }>();
let catalog: { at: number; models: any[] } | null = null;
async function models() {
  if (catalog && Date.now() - catalog.at < 6 * 3600e3) return catalog.models;
  const r = await fetch("https://openrouter.ai/api/v1/models", { signal: AbortSignal.timeout(10000) });
  const data: any = await r.json();
  const list = (data.data || [])
    .filter((m: any) => m.architecture?.output_modalities?.includes("text") && m.supported_parameters?.includes("response_format") && Number(m.pricing?.completion) > 0)
    .map((m: any) => ({
      id: m.id,
      name: String(m.name).slice(0, 120),
      input_price: Math.round(Number(m.pricing.prompt) * 1e6 * 10000) / 10000,
      output_price: Math.round(Number(m.pricing.completion) * 1e6 * 10000) / 10000,
      created: m.created || 0,
    }))
    .filter((m: any) => Number.isFinite(m.input_price) && Number.isFinite(m.output_price));
  catalog = { at: Date.now(), models: list };
  return list;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(req) });
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);
  const body: any = await readJson(req, 20000);
  if (!body || typeof body.action !== "string") return json(req, { error: "invalid_payload" }, 400);
  const p = body.payload && typeof body.payload === "object" ? body.payload : {};
  const db = service();

  // Телевизор: вход по одному паролю → ограниченный токен устройства.
  if (body.action === "tv_login") {
    const ip = (req.headers.get("x-forwarded-for") || "?").split(",")[0].slice(0, 64);
    const now = Date.now(), hit = loginHits.get(ip);
    if (hit && now - hit.at < 600000 && hit.n >= 8) return json(req, { error: "too_many_attempts" }, 429);
    const install = typeof p.installation_id === "string" && /^[0-9a-f-]{36}$/i.test(p.installation_id) ? p.installation_id : null;
    const r = await db.rpc("svc_tv_password_login", { p_password: String(p.password || "").slice(0, 200), p_installation: install });
    if (r.error) return json(req, { error: "unavailable" }, 503);
    if (!r.data?.ok) {
      loginHits.set(ip, hit && now - hit.at < 600000 ? { at: hit.at, n: hit.n + 1 } : { at: now, n: 1 });
      if (loginHits.size > 5000) loginHits.clear();
      return json(req, { error: r.data?.error || "invalid_password" }, r.data?.error === "too_many_attempts" ? 429 : 401);
    }
    return json(req, { token: r.data.token });
  }

  // Cron: пополнение запаса.
  const worker = req.headers.get("x-tv-show-worker");
  if (worker) {
    const a = await db.rpc("rpc_tv_editorial_cron_auth", { p_token: worker });
    if (a.error || a.data !== true || body.action !== "refill") return json(req, { error: "forbidden" }, 403);
    const out = [];
    for (let i = 0; i < 2; i++) {
      const { data: ctx } = await db.rpc("svc_tv_show_context");
      if (!ctx || ctx.stock >= ctx.settings.stock_target || !ctx.settings.auto_generate) break;
      const r = await generate(db);
      out.push(r.ok ? "ok" : r.error);
      if (!r.ok && /бюджет|ключ|ошибкой/.test(r.error)) break;
    }
    out.push(await refillBreaking(db));
    return json(req, { done: out });
  }

  // Пульт: обычная сессия LuzBet администратора (+MFA), права проверяет SQL.
  const token = req.headers.get("Authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return json(req, { error: "unauthorized" }, 401);
  const caller = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
    global: { headers: { Authorization: "Bearer " + token } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const auth = await caller.rpc("rpc_tv_show", { p_action: "auth", p: {} });
  if (auth.error) {
    const m = auth.error.message || "";
    return json(req, { error: m.includes("mfa_required") ? "mfa_required" : "forbidden" }, 403);
  }
  try {
    if (body.action === "models") return json(req, { models: await models() });
    if (body.action === "test") {
      const r = await generate(db);
      const st = await caller.rpc("rpc_tv_show", { p_action: "status", p: {} });
      return json(req, { result: r, status: await withJokes(db, st.data) });
    }
    if (["rate", "people", "person_save"].includes(body.action)) {
      const r2 = await caller.rpc("rpc_tv_show_v2", { p_action: body.action, p });
      if (r2.error) return json(req, { error: r2.error.message.includes("traits_too_long") ? "traits_too_long" : "invalid_request" }, 400);
      return json(req, body.action === "people" ? { people: r2.data } : r2.data);
    }
    if (body.action === "key_status") return json(req, { configured: !!Deno.env.get("TV_AI_OPENROUTER_KEY") });
    if (!["status", "save", "power", "show_now", "breaking_test", "reject", "tv_password"].includes(body.action)) return json(req, { error: "unknown_action" }, 400);
    const r = await caller.rpc("rpc_tv_show", { p_action: body.action, p });
    if (r.error) {
      const known = ["breaking_active", "no_rounds", "password_too_short", "forbidden", "mfa_required"].find((x) => r.error.message.includes(x));
      return json(req, { error: known || "invalid_request" }, known === "forbidden" || known === "mfa_required" ? 403 : 400);
    }
    return json(req, await withJokes(db, r.data));
  } catch (e) {
    return json(req, { error: String((e as Error).message || "unavailable").slice(0, 200) }, 503);
  }
});
