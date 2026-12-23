import { sb, rpc } from "../api.js?v=2.9.1";
import { h, clear, fmt, dt, toast, actionButton, sleep, reducedMotion } from "../ui.js?v=2.9.1";
import { meme } from "../memes.js?v=2.9.1";
import { fairInts, sha256hex, rouletteNumber, shuffle, blackjackReplay, roulettePayout, colorOf,
  diceReplay, minesPositions, minesPayout, crashPoint, plinkoReplay, horseReplay, slotsReplay, hlReplay } from "../fair.js?v=2.9.1";
import { checkEgg } from "../eggs.js?v=2.9.1";
import { cardLabel } from "./shared.js?v=2.9.1";

// ---------- жаргон на человеческий: наводишь курсор/палец — получаешь перевод ----------
const GLOSSARY = [
  ["server seed", "Секретное число казино. Известно только серверу до конца раунда — потом его раскрывают."],
  ["client seed", "Ваше число. Можно поменять в любой момент между раундами — оно тоже влияет на результат."],
  ["nonce", "Порядковый номер ставки на текущей паре сидов. Растёт на 1 каждый раз — как номер квитанции."],
  ["SHA-256", "Функция-«печать»: из секрета получается короткий отпечаток (хеш). Секрет по отпечатку не восстановить, а один и тот же секрет всегда даёт один и тот же отпечаток."],
  ["HMAC-SHA256", "Способ смешать секрет и ваши данные так, чтобы результат нельзя было ни предсказать заранее, ни подделать задним числом."],
  ["хеш", "Отпечаток секрета, который вам показали ДО ставки. После раскрытия секрета отпечаток должен совпасть — иначе казино врёт."],
  ["cursor", "Счётчик внутри одного раунда: если нужно много случайных чисел подряд (например, много карт), берём их одно за другим по этому счётчику."],
  ["Фишера–Йетса", "Стандартный способ честно перетасовать колоду: любой порядок карт равновероятен, подглядеть заранее нельзя."],
  ["смещения по модулю", "Технический приём, без которого некоторые числа выпадали бы чуть чаще других. С ним — все варианты равновероятны."],
  ["commitment", "Обязательство: казино публикует отпечаток секрета до ставки и не может задним числом его подменить."],
];
function glossify(text) {
  let rest = text, out = [];
  while (rest) {
    let best = null;
    for (const [term, tip] of GLOSSARY) {
      const i = rest.indexOf(term);
      if (i !== -1 && (!best || i < best.i)) best = { i, term, tip };
    }
    if (!best) { out.push(rest); break; }
    if (best.i > 0) out.push(rest.slice(0, best.i));
    out.push(h("span", { class: "gloss", tabindex: "0", "data-tip": best.tip }, best.term));
    rest = rest.slice(best.i + best.term.length);
  }
  return out;
}
const P = (...parts) => h("p", { class: "muted" }, ...parts.flatMap((p) => (typeof p === "string" ? glossify(p) : [p])));

export async function mount(root, { app, sub, params }) {
  if (sub === "verify") return verifyPage(root, app, params.get("round"));
  if (sub === "audit") return auditPage(root, app);
  await app.refreshMe();
  const s = app.me.seed;
  const { data: revealed } = await sb.from("fair_seeds").select("id,server_seed,server_seed_hash,client_seed,next_nonce,revealed_at,created_at")
    .eq("status", "revealed").order("revealed_at", { ascending: false }).limit(20);
  const clientInput = h("input", { class: "input mono", maxlength: 64, placeholder: "оставьте пустым — сгенерируем", "aria-label": "Новый client seed" });

  root.append(h("div", { class: "container stack" },
    h("div", { class: "game-head" }, h("div", {}, h("div", { class: "eyebrow" }, "Provably fair"), h("h1", {}, "Честность"))),
    verifyAllCard(app),
    h("a", { class: "card fair-audit-link", href: "#/fairness/audit" },
      h("div", {}, h("div", { class: "eyebrow" }, "Для всех игроков"), h("h3", {}, "Аудит кассы"),
        h("p", { class: "muted" }, "Сколько казино на самом деле возвращает по каждой игре, сколько должно по правилам и как часто выпадает каждое число рулетки.")),
      h("span", { class: "fair-audit-arrow" }, "→")),
    h("div", { class: "card gilded stack" },
      h("h3", {}, "Почему касса не может подкрутить исход"),
      h("div", { class: "fstep-list" },
        h("div", { class: "fstep ok" }, h("div", {}), h("div", { class: "fstep-body" },
          h("div", { class: "fstep-t" }, "Секрет публикуется ДО ставки"),
          h("div", { class: "fstep-d" }, P("Сервер генерирует секретный ", "server seed", " и сразу показывает вам его ", "SHA-256", " ", "хеш", ". Подменить секрет позже нельзя — другой секрет даст другой отпечаток.")))),
        h("div", { class: "fstep ok" }, h("div", {}), h("div", { class: "fstep-body" },
          h("div", { class: "fstep-t" }, "Исход зависит и от вас тоже"),
          h("div", { class: "fstep-d" }, P("Число складывается из секрета казино, вашего ", "client seed", " и счётчика ", "nonce", ". Свою часть казино поменять не может, вашу — вы контролируете сами.")))),
        h("div", { class: "fstep ok" }, h("div", {}), h("div", { class: "fstep-body" },
          h("div", { class: "fstep-t" }, "Всё можно пересчитать"),
          h("div", { class: "fstep-d" }, P("При смене пары сидов старый секрет раскрывается — и любой сыгранный на нём раунд можно проверить прямо в браузере, без доверия к нам.")))),
      ),
      h("details", { class: "more" }, h("summary", {}, "Технические детали (занудно, но честно)"),
        h("div", { class: "stack muted", style: { fontSize: "14px" } },
          P("Поток случайности: ", "HMAC-SHA256", "(key = ", "server seed", ", message = ", "client seed", " : ", "nonce", " : ", "cursor", "), cursor = 0, 1, 2… Каждый блок даёт восемь 32-битных чисел (big-endian)."),
          P("Равномерное целое в [0, m): принимаем u, если u < ⌊2³²/m⌋·m, иначе берём следующее. Результат u mod m. Так нет ", "смещения по модулю", "."),
          P("Рулетка: одно число mod 37. Блэкджек: тасовка ", "Фишера–Йетса", " по 312 картам (6 колод), j = rand(i+1) для i = 311…1; карта c → ранг c mod 13, масть ⌊c/13⌋ mod 4. Порядок раздачи: игрок, дилер, игрок, дилер (закрытая), далее по шузу."),
          P("Dice: число = rand(10000). Mines: тасовка 25 клеток, мины — первые m. Больше/Меньше: тасовка 52 карт, карты того же номинала сгорают. Crash: r = rand(2³¹−1), краш = ⌊97·N/(N−r)⌋/100. Plinko: 12 × rand(2). Скачки: последовательный взвешенный выбор по весам. Слот: остановки барабанов = rand(длина ленты)."),
          P("Сид нельзя сменить, пока идёт незавершённая игра: иначе вы узнали бы будущие карты, мины или точку краха.")))),
    h("div", { class: "card stack" },
      h("div", { class: "eyebrow" }, "Текущая пара сидов"),
      h("dl", { class: "kv" },
        h("dt", {}, ...glossify("Хеш server seed")), h("dd", { class: "mono" }, s.serverSeedHash),
        h("dt", {}, ...glossify("Client seed")), h("dd", { class: "mono" }, s.clientSeed),
        h("dt", {}, ...glossify("Следующий nonce")), h("dd", { class: "num" }, String(s.nextNonce))),
      h("div", { class: "field" }, h("label", {}, "Новый client seed"), clientInput),
      actionButton("Раскрыть сид и начать новый", async () => {
        try {
          const r = await rpc("rpc_rotate_seed", { p_new_client_seed: clientInput.value.trim() || null });
          toast("Сид раскрыт. Теперь все его раунды можно проверить.", "ok");
          await checkEgg("seed_luzbet");
          app.route();
          return r;
        } catch (e) { toast(e.message, "error"); }
      }, { class: "btn primary" })),
    h("div", { class: "card stack" },
      h("div", { class: "eyebrow" }, "Раскрытые сиды"),
      (revealed || []).length ? h("div", { class: "table-wrap" }, h("table", { class: "table" },
        h("thead", {}, h("tr", {}, h("th", {}, "Раскрыт"), h("th", {}, "Server seed"), h("th", {}, "Client seed"), h("th", { class: "r" }, "Раундов"))),
        h("tbody", {}, revealed.map((x) => h("tr", {}, h("td", {}, dt(x.revealed_at)), h("td", { class: "mono" }, x.server_seed),
          h("td", { class: "mono" }, x.client_seed), h("td", { class: "r num" }, fmt(x.next_nonce)))))))
        : h("p", { class: "muted" }, "Пока ни один сид не раскрыт. Раскройте текущий, чтобы проверить сыгранные раунды."),
      h("a", { href: "#/history" }, "Выбрать раунд для проверки в истории →"))));
}

async function verifyPage(root, app, roundId) {
  const out = h("div", { class: "stack" });
  root.append(h("div", { class: "container stack" },
    h("div", { class: "game-head" }, h("div", {}, h("div", { class: "eyebrow" }, "Верификатор"), h("h1", {}, "Проверка раунда"))), out));
  if (!roundId) { out.appendChild(h("p", { class: "muted" }, "Выберите раунд в истории.")); return; }
  const { data: r } = await sb.from("casino_rounds").select("*").eq("id", roundId).single();
  if (!r) { out.appendChild(h("p", { class: "loss" }, "Раунд не найден.")); return; }
  const { data: seed } = await sb.from("fair_seeds").select("*").eq("id", r.seed_id).single();
  const { data: actions } = await sb.from("casino_actions").select("seq,action").eq("round_id", r.id).order("seq");

  const facts = h("dl", { class: "kv" },
    h("dt", {}, "Игра"), h("dd", {}, r.game_slug),
    h("dt", {}, "Раунд"), h("dd", { class: "mono" }, r.id),
    h("dt", {}, "Правила"), h("dd", { class: "mono" }, r.rule_version_id),
    h("dt", {}, ...glossify("Хеш server seed")), h("dd", { class: "mono" }, r.server_seed_hash),
    h("dt", {}, ...glossify("Server seed")), h("dd", { class: "mono" }, seed?.server_seed || "ещё не раскрыт"),
    h("dt", {}, ...glossify("Client seed")), h("dd", { class: "mono" }, r.client_seed),
    h("dt", {}, ...glossify("Nonce")), h("dd", { class: "mono" }, String(r.nonce)),
    h("dt", {}, "Исход на сервере"), h("dd", {}, r.game_slug === "roulette" ? `${r.state.number}, выплата ${fmt(r.payout)}` : `выплата ${fmt(r.payout)}`));
  const { data: rv } = await sb.from("game_rule_versions").select("rules").eq("id", r.rule_version_id).maybeSingle();
  const rules = rv?.rules || {};
  const verdictEl = h("div");
  out.append(h("div", { class: "card stack" }, facts), verdictEl);

  if (!seed?.server_seed) {
    clear(verdictEl, h("div", { class: "card stack" },
      h("p", {}, "Сид этого раунда ещё активен, поэтому серверный секрет не раскрыт. Раскройте пару сидов — проверить можно будет сразу."),
      actionButton("Раскрыть сид сейчас", async () => {
        try { await rpc("rpc_rotate_seed", { p_new_client_seed: null }); app.route(); } catch (e) { toast(e.message, "error"); }
      }, { class: "btn primary" })));
    return;
  }

  const STEP_LABELS = {
    roulette: ["Сверяем отпечаток секрета", "Пересчитываем число из сидов", "Пересчитываем выплату по вашим ставкам"],
    blackjack: ["Сверяем отпечаток секрета", "Пересчитываем ваши карты из шуза", "Сверяем карты дилера", "Пересчитываем выплату по правилам"],
  };
  const button = actionButton("Проверить, что касса тебя не наебала", async () => {
    const checks = await checkRound(r, seed.server_seed, actions || [], rules);
    const pass = checks.every((c) => c[1]);
    const labels = STEP_LABELS[r.game_slug] || checks.map((_, i) => (i === 0 ? "Сверяем отпечаток секрета" : `Пересчитываем шаг ${i + 1} из сидов`));

    // Наглядный степпер: шаги появляются по одному, прогресс-бар растёт — цифры и термины остаются занудными,
    // но человек видит, что именно и в каком порядке проверяется, а не разом вываленный список.
    const stepEls = checks.map((_, i) => h("div", { class: "fstep pending" }, h("div", {}),
      h("div", { class: "fstep-body" }, h("div", { class: "fstep-t" }, labels[i] || `Шаг ${i + 1}`), h("div", { class: "fstep-d mono" }, ""))));
    const bar = h("div", { class: "fbar" });
    clear(verdictEl,
      h("div", { class: "card stack" },
        h("div", { class: "row", style: { justifyContent: "space-between" } }, h("b", {}, "Идёт проверка…"), h("span", { class: "muted num", id: "fpct" }, "0%")),
        h("div", { class: "fbar-wrap" }, bar),
        h("div", { class: "fstep-list" }, stepEls)));
    const pct = verdictEl.querySelector("#fpct");
    const step = reducedMotion() ? 0 : 260;
    for (let i = 0; i < checks.length; i++) {
      stepEls[i].className = "fstep active";
      if (step) await sleep(step);
      const [text, ok] = checks[i];
      stepEls[i].className = "fstep " + (ok ? "ok" : "bad");
      stepEls[i].querySelector(".fstep-d").className = "fstep-d mono";
      stepEls[i].querySelector(".fstep-d").textContent = text;
      const p = Math.round(((i + 1) / checks.length) * 100);
      bar.style.width = p + "%"; bar.className = "fbar" + (ok ? "" : " bad");
      pct.textContent = p + "%";
      if (step) await sleep(90);
    }
    if (step) await sleep(250);
    clear(verdictEl, h("div", { class: ["verdict", pass ? "pass" : "fail"] },
      h("h2", {}, pass ? "✓ Результат подтверждён." : "✗ Проверка не прошла"),
      h("p", { class: "meme-line" }, meme(pass ? "fair.pass" : "fair.fail")),
      h("div", { class: "fstep-list", style: { textAlign: "left", marginTop: "16px" } },
        checks.map(([t, ok], i) => h("div", { class: "fstep " + (ok ? "ok" : "bad") }, h("div", {}),
          h("div", { class: "fstep-body" }, h("div", { class: "fstep-t" }, labels[i] || `Шаг ${i + 1}`), h("div", { class: "fstep-d mono" }, t)))))));
  }, { class: "btn primary lg block" });
  verdictEl.appendChild(h("p", { class: "muted small" }, "Кнопка ниже прогоняет проверку по шагам — каждый шаг подписан по-человечески, цифры внутри те же самые, что видит сервер."));
  verdictEl.appendChild(button);
}

// Полная проверка одного раунда: отпечаток секрета + пересчёт исхода и выплаты из сидов.
export async function checkRound(r, serverSeed, actions, rules) {
  const checks = [];
  const hash = await sha256hex(serverSeed);
  checks.push(["SHA-256(server seed) совпадает с хешем, показанным до ставки", hash === r.server_seed_hash]);
  if (r.game_slug === "roulette") {
    const n = await rouletteNumber(serverSeed, r.client_seed, r.nonce);
    checks.push([`Число из сидов: ${n} (${colorOf(n)})`, n === r.state.number]);
    const pay = roulettePayout(r.request, n);
    checks.push([`Выплата по вашим ставкам: ${fmt(pay)} ЛК`, pay === Number(r.payout)]);
  } else if (r.game_slug === "blackjack") {
    const deck = await shuffle(serverSeed, r.client_seed, r.nonce);
    const acts = (actions || []).filter((a) => a.action !== "start").map((a) => a.action);
    const rep = blackjackReplay(deck, Number(r.request.bet), acts);
    const sameHands = JSON.stringify(rep.hands.map((x) => x.cards)) === JSON.stringify(r.state.hands.map((x) => x.cards));
    checks.push([`Шуз из сидов → ваши руки: ${rep.hands.map((x) => x.cards.map(cardLabel).join(" ")).join(" | ")}`, sameHands]);
    checks.push([`Дилер: ${rep.dealer.map(cardLabel).join(" ")}`, JSON.stringify(rep.dealer) === JSON.stringify(r.state.dealer)]);
    checks.push([`Выплата по правилам: ${fmt(rep.payout)} ЛК`, rep.payout === Number(r.payout)]);
  } else {
    checks.push(...await gameChecks(r, serverSeed, actions || [], rules));
  }
  return checks;
}

// Checks for the games pack. Each mirrors the published algorithm (see rule version), not the server code.
async function gameChecks(r, S, actions, rules) {
  const C = r.client_seed, N = r.nonce, st = r.state || {}, req = r.request || {}, bet = Number(r.bet_total), pay = Number(r.payout);
  const out = [];
  if (["radar","polar"].includes(r.game_slug)) {
    const radar = r.game_slug === "radar", plan = req.plan;
    const draws = await fairInts(S,C,N,radar?[8,8,8]:[5,4]);
    if (!radar) {
      const remaining = [0,1,2,3,4].filter(i=>i!==draws[0]);
      draws[1] = remaining[draws[1]];
    }
    const mode = radar ? plan[1] : new Set(plan).size;
    const beam = Array.from({length:mode},(_,i)=>(i+plan[0])%8);
    const hits = radar ? draws.filter(n=>beam.includes(n)).length : plan.filter(n=>!draws.includes(n)).length;
    const rates = rules.pay100[mode];
    let rate = rates[hits];
    if (!radar) {
      if (plan.every(n=>n===draws[0])) draws.pop();
      else {
        const pool = st.pool;
        const prices = [0,1,2,3,4].map(i=>i===draws[0]?null:rates[plan.filter(n=>n!==draws[0]&&n!==i).length]);
        out.push(["Условия рейса и сцепка",JSON.stringify(prices)===JSON.stringify(st.rates) &&
          [0,2,4].includes(pool.length) && pool.length===new Set(pool).size && pool.every(i=>Number.isInteger(prices[i]))]);
        if (pool.includes(draws[1])) rate=pool.reduce((a,i)=>a+prices[i],0)/pool.length;
      }
    }
    const payout = Math.floor(bet*rate/100);
    out.push(["План и результат · "+draws.map(n=>n+1).join(" · "), JSON.stringify(plan)===JSON.stringify(st.plan) &&
      JSON.stringify(draws)===JSON.stringify(st.draws) && hits===st.hits]);
    out.push(["Выплата "+fmt(payout)+" ЛК", payout===pay && rate/100===st.multiplier && req.bet===bet]);
  } else if (["keno","coins"].includes(r.game_slug)) {
    const keno = r.game_slug === "keno";
    const pool = Array.from({length:10},(_,i)=>i+1);
    const draws = (await fairInts(S,C,N,keno?[10,9,8]:[2,2,2])).map(i=>keno?pool.splice(i,1)[0]:i);
    const hits = keno ? draws.filter(n=>req.picks.includes(n)).length : draws.reduce((a,b)=>a+b);
    const rate = keno ? [0,40,300,2820][hits] : hits===req.picks[0] ? [776,258,258,776][hits] : 0;
    const payout = Math.floor(bet*rate/100);
    out.push(["Розыгрыш из сидов · "+draws.join(" · "), JSON.stringify(draws)===JSON.stringify(st.draws) && hits===st.hits]);
    out.push(["Выплата "+fmt(payout)+" ЛК", payout===pay]);
  } else if (r.game_slug === "dice") {
    const x = await diceReplay(S, C, N, { bet, chance: Number(req.chance), direction: req.direction });
    out.push([`Число из сидов: ${(x.roll / 100).toFixed(2)}`, x.roll === Number(st.roll)]);
    out.push([`Выплата: ${fmt(x.payout)} ЛК`, x.payout === pay]);
  } else if (r.game_slug === "mines") {
    const m = Number(req.mines), mines = await minesPositions(S, C, N, m), rev = st.revealed || [];
    out.push([`Мины из сидов: ${mines.map((t) => t + 1).join(", ")}`, JSON.stringify(mines) === JSON.stringify(st.minePositions)]);
    if (st.phase === "BOOM") out.push([`Вы открыли клетку ${Number(st.hit) + 1} — там мина`, mines.includes(Number(st.hit)) && pay === 0]);
    else out.push([`${rev.length} чистых клеток → выплата ${fmt(minesPayout(bet, m, rev.length))} ЛК`, !rev.some((t) => mines.includes(t)) && minesPayout(bet, m, rev.length) === pay]);
  } else if (r.game_slug === "crash") {
    const cx = await crashPoint(S, C, N), crash = Math.round(Number(st.crash) * 100);
    out.push([`Точка краха из сидов: ×${(cx / 100).toFixed(2)}`, cx === crash]);
    if (st.phase === "CASHED") {
      const co = Math.round(Number(st.cashout) * 100);
      out.push([`Вывод на ×${(co / 100).toFixed(2)} не выше точки краха`, co <= cx]);
      out.push([`Выплата ⌊${fmt(bet)} × ${(co / 100).toFixed(2)}⌋ = ${fmt(Math.floor((bet * co) / 100))} ЛК`, Math.floor((bet * co) / 100) === pay]);
    } else out.push(["Вывода не было до краха → выплата 0", pay === 0]);
  } else if (r.game_slug === "plinko") {
    const x = await plinkoReplay(S, C, N, bet, rules.tables[req.risk]);
    out.push([`Путь шарика: ${x.path.map((b) => (b ? "→" : "←")).join("")} → лунка ${x.bucket}`, JSON.stringify(x.path) === JSON.stringify(st.path)]);
    out.push([`Выплата ×${rules.tables[req.risk][x.bucket]}: ${fmt(x.payout)} ЛК`, x.payout === pay]);
  } else if (r.game_slug === "horse") {
    const w = rules.horses.map((h0) => h0.w), bets = (Array.isArray(req) ? req : []).map((b) => ({ h: Number(b.h), a: Number(b.a) }));
    const x = await horseReplay(S, C, N, w, bets);
    out.push([`Порядок финиша: ${x.order.map((i) => i + 1).join(" → ")}`, JSON.stringify(x.order) === JSON.stringify(st.order)]);
    out.push([`Выплата по коэффициентам: ${fmt(x.payout)} ЛК`, x.payout === pay]);
  } else if (r.game_slug === "businka_slots") {
    const x = await slotsReplay(S, C, N, bet, rules);
    out.push([`Остановки барабанов (${x.spins.length} спин${x.spins.length > 1 ? "ов" : ""})`, JSON.stringify(x.spins.map((s) => s.stops)) === JSON.stringify((st.spins || []).map((s) => s.stops))]);
    out.push([`Выплата по таблице: ${fmt(x.payout)} ЛК`, x.payout === pay]);
  } else if (r.game_slug === "higher_lower") {
    const acts = actions.map((a) => a.action).filter((a) => ["higher", "lower", "cashout"].includes(a));
    const x = await hlReplay(S, C, N, bet, acts);
    const ids = (st.history || []).map((c) => c.id);
    out.push([`Карты из колоды: ${x.cards.map(hlLabel).join(" ")}`, JSON.stringify(x.cards) === JSON.stringify(ids)]);
    out.push([`Выплата: ${fmt(x.payout)} ЛК`, x.payout === pay]);
  } else {
    out.push(["Для этой игры верификатор ещё не написан", false]);
  }
  return out;
}

const HL_R = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];
export const hlLabel = (c) => HL_R[c % 13] + ["♠", "♥", "♦", "♣"][Math.floor(c / 13)];


// ---------- «Проверить всё в один клик» ----------
function verifyAllCard(app) {
  const box = h("div", { class: "stack" });
  const btn = actionButton("Проверить все мои раунды", () => verifyAll(app, box, btn), { class: "btn primary lg block" });
  return h("div", { class: "card gilded stack fair-all" },
    h("div", { class: "eyebrow" }, "Один клик"),
    h("h3", {}, "Проверить все мои раунды"),
    h("p", { class: "muted" }, "Раскроем текущий сид и прямо в вашем браузере пересчитаем каждый сыгранный раунд: карты, числа, мины, точки краха и выплаты. Сервер в проверке не участвует — только опубликованные правила и математика."),
    btn, box);
}

async function verifyAll(app, box, btn) {
  clear(box);
  const note = (t, cls = "muted") => box.appendChild(h("p", { class: cls }, t));
  // 1. Раскрываем текущий сид, если на нём уже есть раунды.
  try {
    await app.refreshMe();
    if (Number(app.me.seed?.nextNonce) > 0) await rpc("rpc_rotate_seed", { p_new_client_seed: null });
  } catch (e) {
    if (e.code === "round_in_progress") note("Сейчас идёт незавершённая игра — её сид раскроем в следующий раз. Проверяем всё, что уже раскрыто.", "loss");
    else { note(e.message, "loss"); return; }
  }
  // 2. Раскрытые сиды и раунды на них (RLS: только свои).
  const { data: seeds, error: se } = await sb.from("fair_seeds").select("id,server_seed").eq("status", "revealed").limit(1000);
  if (se) return note("Не удалось загрузить сиды.", "loss");
  const secret = new Map((seeds || []).filter((x) => x.server_seed).map((x) => [x.id, x.server_seed]));
  if (!secret.size) return note("Пока нечего проверять: сыграйте хотя бы один раунд.");
  const rounds = [];
  const ids = [...secret.keys()];
  for (let i = 0; i < ids.length; i += 100) {
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from("casino_rounds").select("*").in("seed_id", ids.slice(i, i + 100)).eq("status", "finished")
        .order("created_at").range(from, from + 999);
      if (error) return note("Не удалось загрузить раунды.", "loss");
      rounds.push(...data);
      if (data.length < 1000) break;
    }
  }
  if (!rounds.length) return note("На раскрытых сидах нет завершённых раундов.");
  // 3. Действия игрока (блэкджек, больше/меньше) и версии правил.
  const needActs = rounds.filter((r) => ["blackjack", "higher_lower"].includes(r.game_slug)).map((r) => r.id);
  const acts = new Map();
  for (let i = 0; i < needActs.length; i += 150) {
    const { data } = await sb.from("casino_actions").select("round_id,seq,action").in("round_id", needActs.slice(i, i + 150)).order("seq");
    for (const a of data || []) (acts.get(a.round_id) || acts.set(a.round_id, []).get(a.round_id)).push(a);
  }
  const ruleIds = [...new Set(rounds.map((r) => r.rule_version_id))];
  const { data: rv } = await sb.from("game_rule_versions").select("id,rules").in("id", ruleIds);
  const rules = new Map((rv || []).map((x) => [x.id, x.rules || {}]));
  // 4. Проверка с прогрессом.
  const bar = h("div", { class: "fbar" }), label = h("span", { class: "muted num" }, "0 / " + rounds.length);
  box.append(h("div", { class: "row", style: { justifyContent: "space-between" } }, h("b", {}, "Пересчитываем…"), label), h("div", { class: "fbar-wrap" }, bar));
  const byGame = new Map(), bad = [];
  for (let i = 0; i < rounds.length; i++) {
    const r = rounds[i];
    let ok = false;
    try { ok = (await checkRound(r, secret.get(r.seed_id), acts.get(r.id) || [], rules.get(r.rule_version_id) || {})).every((c) => c[1]); } catch { ok = false; }
    const g = byGame.get(r.game_slug) || { n: 0, ok: 0, bet: 0, pay: 0 };
    g.n++; g.ok += ok ? 1 : 0; g.bet += Number(r.bet_total); g.pay += Number(r.payout);
    byGame.set(r.game_slug, g);
    if (!ok) bad.push(r);
    if (i % 5 === 4 || i === rounds.length - 1) {
      bar.style.width = Math.round(((i + 1) / rounds.length) * 100) + "%";
      bar.className = "fbar" + (bad.length ? " bad" : "");
      label.textContent = (i + 1) + " / " + rounds.length;
      await sleep(0);
    }
  }
  const okCount = rounds.length - bad.length;
  const NAMES = { roulette: "Рулетка", blackjack: "Блэкджек", businka_slots: "Слоты", crash: "Крэш", dice: "Кости", mines: "Мины", higher_lower: "Больше/Меньше", plinko: "Плинко", horse: "Скачки" };
  clear(box,
    h("div", { class: ["verdict", bad.length ? "fail" : "pass"] },
      h("h2", {}, bad.length ? `✗ ${bad.length} из ${rounds.length} не сошлись` : `✓ ${okCount} из ${rounds.length} раундов честные`),
      h("p", { class: "meme-line" }, meme(bad.length ? "fair.fail" : "fair.pass"))),
    h("div", { class: "table-wrap" }, h("table", { class: "table" },
      h("thead", {}, h("tr", {}, h("th", {}, "Игра"), h("th", { class: "r" }, "Раундов"), h("th", { class: "r" }, "Честных"), h("th", { class: "r" }, "Поставлено"), h("th", { class: "r" }, "Вернулось"))),
      h("tbody", {}, [...byGame].sort((a, b) => b[1].n - a[1].n).map(([k, g]) => h("tr", {},
        h("td", {}, NAMES[k] || k), h("td", { class: "r num" }, fmt(g.n)), h("td", { class: "r num " + (g.ok === g.n ? "win" : "loss") }, fmt(g.ok)),
        h("td", { class: "r num" }, fmt(g.bet)), h("td", { class: "r num" }, fmt(g.pay))))))),
    bad.length ? h("div", { class: "stack" }, h("b", {}, "Не сошлись — откройте подробную проверку:"),
      bad.slice(0, 20).map((r) => h("a", { href: "#/fairness/verify?round=" + r.id }, (NAMES[r.game_slug] || r.game_slug) + " · " + dt(r.created_at) + " →"))) : null,
    h("p", { class: "muted small" }, "Новый сид уже выдан: следующие раунды можно будет проверить так же, одной кнопкой."));
  await app.refreshMe().catch(() => {});
}

// ---------- «Аудит кассы» ----------
// Теоретический возврат по опубликованным правилам (tests/math: симуляции на миллионах раундов).
const THEORY = { roulette: 97.3, blackjack: 99.4, businka_slots: 96.2, crash: 97, dice: 97, mines: 97, higher_lower: 97, plinko: 97.1, horse: 95 };
const GAME_NAMES = { roulette: "Рулетка", blackjack: "Блэкджек", businka_slots: "Слоты", crash: "Крэш", dice: "Кости", mines: "Мины", higher_lower: "Больше/Меньше", plinko: "Плинко", horse: "Скачки" };

async function auditPage(root) {
  const out = h("div", { class: "stack" }, h("p", { class: "muted" }, "Ревизор пересчитывает кассу…"));
  root.append(h("div", { class: "container stack" },
    h("div", { class: "game-head" }, h("div", {}, h("div", { class: "eyebrow" }, "Ревизионная комиссия"), h("h1", {}, "Аудит кассы"))),
    h("p", { class: "muted" }, "Все сыгранные раунды всех игроков, без имён. Казино в среднем возвращает 95–99% ставок — остальное и есть его преимущество. На малом числе раундов везение может увести цифру далеко от нормы в любую сторону; коридор показывает, где ей положено быть при честной игре."),
    out, h("a", { href: "#/fairness" }, "← К проверке своих раундов")));
  let a;
  try { a = await rpc("rpc_fair_audit"); } catch (e) { clear(out, h("p", { class: "loss" }, e.message)); return; }
  const games = (a.games || []).filter((g) => THEORY[g.game] !== undefined);
  const totBet = games.reduce((s, g) => s + Number(g.bet), 0), totPay = games.reduce((s, g) => s + Number(g.payout), 0);
  const casino = totBet - totPay;
  const rows = games.map((g) => {
    const n = Number(g.rounds), rtp = Number(g.bet) ? (Number(g.payout) / Number(g.bet)) * 100 : 0, th = THEORY[g.game];
    const half = n > 1 ? (1.96 * Number(g.sd) / Math.sqrt(n)) * 100 : 100;
    const lo = Math.max(0, th - half), hi = th + half;
    const verdict = n < 30 ? ["мало данных", "muted"] : rtp < lo ? ["кассе везёт", "loss"] : rtp > hi ? ["игрокам везёт", "win"] : ["в пределах нормы", "win"];
    const scale = Math.max(150, hi + 10);
    const bar = h("div", { class: "audit-bar", title: `Норма ${lo.toFixed(0)}–${hi.toFixed(0)}%` },
      h("span", { class: "audit-band", style: { left: (lo / scale) * 100 + "%", width: ((hi - lo) / scale) * 100 + "%" } }),
      h("span", { class: "audit-theory", style: { left: (th / scale) * 100 + "%" } }),
      h("span", { class: "audit-fact " + verdict[1], style: { left: Math.min(100, (rtp / scale) * 100) + "%" } }));
    return h("tr", {},
      h("td", {}, GAME_NAMES[g.game]),
      h("td", { class: "r num" }, fmt(n)),
      h("td", { class: "r num" }, rtp.toFixed(1) + "%"),
      h("td", { class: "r num muted" }, th + "%"),
      h("td", { class: "audit-cell" }, bar),
      h("td", { class: verdict[1] }, verdict[0]),
      h("td", { class: "r num muted" }, "×" + Number(g.best_mult || 0).toLocaleString("ru-RU")));
  });
  const counts = a.roulette || {}, spins = Object.values(counts).reduce((s, x) => s + Number(x), 0);
  const exp = spins / 37;
  const chi2 = spins ? Array.from({ length: 37 }, (_, i) => (Number(counts[i] || 0) - exp) ** 2 / exp).reduce((s, x) => s + x, 0) : 0;
  const maxC = Math.max(1, ...Array.from({ length: 37 }, (_, i) => Number(counts[i] || 0)));
  const wheel = h("div", { class: "audit-wheel" }, Array.from({ length: 37 }, (_, i) =>
    h("div", { class: "audit-col", title: `${i}: ${counts[i] || 0} раз` },
      h("span", { class: "audit-colbar " + colorOf(i), style: { height: (Number(counts[i] || 0) / maxC) * 100 + "%" } }),
      h("small", {}, String(i)))));
  clear(out,
    h("div", { class: "lb-kpis audit-kpis" },
      h("div", { class: "card" }, h("div", { class: "eyebrow" }, "Раундов сыграно"), h("div", { class: "v num" }, fmt(games.reduce((s, g) => s + Number(g.rounds), 0)))),
      h("div", { class: "card" }, h("div", { class: "eyebrow" }, "Вернулось игрокам"), h("div", { class: "v num" }, totBet ? ((totPay / totBet) * 100).toFixed(1) + "%" : "—")),
      h("div", { class: "card" }, h("div", { class: "eyebrow" }, casino >= 0 ? "Касса в плюсе" : "Касса в минусе"), h("div", { class: "v num " + (casino >= 0 ? "loss" : "win") }, (casino >= 0 ? "+" : "−") + fmt(Math.abs(casino)) + " ЛК")),
      h("div", { class: "card" }, h("div", { class: "eyebrow" }, "Раскрыто сидов"), h("div", { class: "v num" }, fmt(a.seeds?.revealed || 0)))),
    h("div", { class: "card stack" },
      h("h3", {}, "Возврат по играм"),
      h("div", { class: "table-wrap" }, h("table", { class: "table audit-table" },
        h("thead", {}, h("tr", {}, h("th", {}, "Игра"), h("th", { class: "r" }, "Раундов"), h("th", { class: "r" }, "Факт"), h("th", { class: "r" }, "Норма"),
          h("th", {}, "Где факт относительно коридора"), h("th", {}, "Вывод"), h("th", { class: "r" }, "Лучший ×"))),
        h("tbody", {}, rows))),
      h("p", { class: "muted small" }, "Полоса — коридор, в который при честной игре попадает 95% случаев для такого числа раундов. Чёрточка — норма по правилам, точка — факт.")),
    h("div", { class: "card stack" },
      h("h3", {}, "Числа рулетки"),
      spins ? wheel : h("p", { class: "muted" }, "Рулетку ещё не крутили."),
      h("p", { class: "muted small" }, spins < 370
        ? `Спинов: ${spins}. Для вывода о ровности нужно хотя бы 370 (по 10 на число) — пока это просто красивый график.`
        : `Спинов: ${spins}. Хи-квадрат = ${chi2.toFixed(1)} при пороге 58,6 (1%): ${chi2 < 58.6 ? "числа выпадают равномерно" : "подозрительно неровно — сообщите администрации"}.`)));
}
