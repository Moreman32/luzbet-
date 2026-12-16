// Новогоднее оформление «Советский Новый год»: гирлянда, ёлочные игрушки, снег, открытка в лобби.
// Включается само с 1 декабря по 14 января. Чисто декоративное: pointer-events:none, игры и вёрстку не трогает.
// Принудительно: ?ny=1 / ?ny=0 в адресе (запоминается). Снег отключается кнопкой ❄ в шапке.
import { h } from "./ui.js?v=2.9.1";
import { rpc } from "./api.js?v=2.9.1";

const KEY = "lb-ny", SNOW_KEY = "lb-ny-snow";
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* приватный режим */ } };

(() => {
  const m = location.search.match(/[?&]ny=([01])/) || location.hash.match(/[?&]ny=([01])/);
  if (m) write(KEY, m[1] === "1" ? "on" : "off");
})();

export function nyActive(now = new Date()) {
  const forced = read(KEY);
  if (forced === "on") return true;
  if (forced === "off") return false;
  const m = now.getMonth(), d = now.getDate();
  return m === 11 || (m === 0 && d <= 14);
}
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const NY_TS = Date.UTC(2026, 11, 31, 22, 0, 0); // 1 января 2027, 00:00 по Никосии

export const NY_TICKER = [
  "Главк сообщает: план по мандаринам перевыполнен на 140%",
  "Дед Мороз прошёл проверку честности. Подарки — по сиду",
  "Ёлка в конторе установлена. Индекс на гирлянду построен",
  "Оливье признан стратегическим резервом отдела",
  "Бой курантов — единственный дедлайн, который никто не переносит",
  "Снегурочка сменила client seed. Чудо остаётся проверяемым",
];

// ---------- шапка: гирлянда, игрушки, кнопка снега ----------
const BULBS = ["#d8343f", "#f2c14e", "#3fae6b", "#4f8fe0", "#e07a2f", "#c45bd0"];
export function decorateShell(header) {
  if (!nyActive()) { document.body.classList.remove("ny"); stopSnow(); return; }
  document.body.classList.add("ny");
  const g = h("div", { class: "ny-garland", "aria-label": "Гирлянда" });
  const n = innerWidth < 700 ? 14 : 30;
  const svg = `<svg viewBox="0 0 1000 30" preserveAspectRatio="none"><path d="${wirePath(n)}" fill="none" stroke="#2c3b2a" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
  g.innerHTML = svg;
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / n, y = sag(x * n % 1);
    const b = document.createElement("button");
    b.type = "button"; b.setAttribute("aria-label", "Лампочка " + (i + 1));
    b.className = "ny-bulb";
    b.style.left = x * 100 + "%";
    b.style.top = 1 + y * 8 + "px";
    b.style.setProperty("--c", BULBS[i % BULBS.length]);
    b.style.animationDelay = ((i * 0.37) % 2.4).toFixed(2) + "s";
    g.appendChild(b);
  }
  // Стеклянные игрушки на нитках — по краям, не над кнопками.
  for (const [prop, pos, kind, len] of [["left", "2%", "ball red", 34], ["left", "7%", "icicle", 22], ["right", "3%", "ball gold", 40], ["right", "9%", "cone", 26]]) {
    const t = document.createElement("span");
    t.className = "ny-toy " + kind;
    t.style[prop] = pos; // CSSOM — разрешено CSP, в отличие от атрибута style
    t.style.setProperty("--len", len + "px");
    g.appendChild(t);
  }
  header.appendChild(g);
  const btn = h("button", { class: "ny-snow-btn", type: "button", title: "Снег: вкл/выкл", "aria-label": "Включить или выключить снег",
    "aria-pressed": String(snowOn()), onclick: () => { write(SNOW_KEY, snowOn() ? "off" : "on"); btn.setAttribute("aria-pressed", String(snowOn())); snowOn() ? startSnow() : stopSnow(); } }, "❄");
  header.querySelector(".balance-pill")?.before(btn);
  if (snowOn()) startSnow();
}
function sag(t) { return Math.sin(Math.PI * t); } // провис между крючками
function wirePath(n) {
  let d = "M0 4";
  for (let i = 0; i < n; i++) {
    const x0 = (i / n) * 1000, x1 = ((i + 1) / n) * 1000;
    d += ` Q${((x0 + x1) / 2).toFixed(1)} 34 ${x1.toFixed(1)} 4`;
  }
  return d;
}

// ---------- снег ----------
const snowOn = () => read(SNOW_KEY) !== "off" && !reduced();
let canvas = null, raf = 0, flakes = [], last = 0;
function startSnow() {
  if (canvas || reduced()) return;
  canvas = document.createElement("canvas");
  canvas.className = "ny-snow";
  canvas.setAttribute("aria-hidden", "true");
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  const fit = () => {
    // Cap the full-screen snow canvas at roughly 2 MP on HiDPI screens.
    const dpr = Math.min(2, devicePixelRatio || 1, Math.sqrt(2100000 / Math.max(1, innerWidth * innerHeight)));
    canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const want = innerWidth < 700 ? 28 : 55;
    while (flakes.length < want) flakes.push(flake(true));
    flakes.length = want;
  };
  fit();
  addEventListener("resize", fit);
  canvas._fit = fit;
  const step = (t) => {
    raf = requestAnimationFrame(step);
    if (document.hidden || t - last < 33) return; // ~30 кадров/с
    const dt = Math.min(0.1, (t - last) / 1000 || 0.033);
    last = t;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const f of flakes) {
      f.y += f.v * dt; f.p += dt * f.w; f.x += Math.sin(f.p) * 12 * dt;
      if (f.y > innerHeight + 6) Object.assign(f, flake(false));
      ctx.globalAlpha = f.a;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fillStyle = "#eef4ff"; ctx.fill();
    }
  };
  raf = requestAnimationFrame(step);
}
function flake(anywhere) {
  return { x: Math.random() * innerWidth, y: anywhere ? Math.random() * innerHeight : -6, r: 0.8 + Math.random() * 2.2,
    v: 14 + Math.random() * 30, w: 0.6 + Math.random() * 1.2, p: Math.random() * 6, a: 0.35 + Math.random() * 0.5 };
}
function stopSnow() {
  cancelAnimationFrame(raf);
  if (canvas) { removeEventListener("resize", canvas._fit); canvas.remove(); }
  canvas = null; flakes = [];
}

// ---------- открытка в лобби ----------
export function lobbyPostcard() {
  if (!nyActive()) return null;
  const left = h("span", { class: "num" });
  const tick = () => {
    const ms = NY_TS - Date.now();
    if (ms <= 0) { left.textContent = "Ура! Наступил 2027-й"; return false; }
    const d = Math.floor(ms / 864e5), hh = Math.floor(ms / 36e5) % 24, mm = Math.floor(ms / 6e4) % 60, ss = Math.floor(ms / 1e3) % 60;
    left.textContent = `${d} д ${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
    return true;
  };
  const card = h("section", { class: "ny-card", "aria-label": "Новогодняя открытка" },
    h("div", { class: "ny-card-stars", "aria-hidden": "true" }),
    h("div", { class: "ny-card-body" },
      h("div", { class: "ny-card-eyebrow" }, "Профком конторы «ЛузБет» поздравляет"),
      h("h2", { class: "ny-card-title" }, Date.now() < NY_TS ? "С наступающим 2027\u2011м, товарищи!" : "С Новым 2027 годом, товарищи!"),
      h("p", { class: "ny-card-text" }, "Пусть сиды будут удачными, реплика — без отставания, а каждый раунд — проверяемым. Мандарины выдаются в порядке живой очереди."),
      h("div", { class: "ny-card-count" }, h("small", {}, Date.now() < NY_TS ? "До боя курантов" : "Праздник продолжается"), left)),
    h("div", { class: "ny-card-art", "aria-hidden": "true" },
      h("span", { class: "ny-ball b1" }), h("span", { class: "ny-ball b2" }), h("span", { class: "ny-ball b3" }),
      h("span", { class: "ny-mandarin m1" }), h("span", { class: "ny-mandarin m2" })));
  if (tick()) {
    const id = setInterval(() => { if (!card.isConnected || !tick()) clearInterval(id); }, 1000);
  }
  return card;
}

// ---------- Приказ №31-12 (один раз за сезон) ----------
const ORDER_KEY = "lb-ny-order-2027";
export function showOrderOnce(modal) {
  if (!nyActive() || read(ORDER_KEY)) return;
  const m = modal(h("div", { class: "ny-order" },
    h("div", { class: "ny-order-head" }, h("div", {}, "КОНТОРА «ЛУЗБЕТ»"), h("small", {}, "отдел праздничного учёта и мандаринового контроля")),
    h("h2", {}, "ПРИКАЗ № 31-12"),
    h("div", { class: "ny-order-meta" }, h("span", {}, "от 01.12.2026"), h("span", {}, "г. Никосия")),
    h("p", { class: "ny-order-about" }, "О проведении Нового 2027 года силами конторы"),
    h("p", {}, "В целях повышения праздничного настроения и в связи с приближением боя курантов"),
    h("p", { class: "ny-order-cmd" }, "ПРИКАЗЫВАЮ:"),
    h("ol", {},
      h("li", {}, "Считать декабрь месяцем повышенной праздничности. Грусть допускается только по служебной записке."),
      h("li", {}, "Выдавать мандарины по одному в одни руки. Двенадцать мандаринов спрятаны в разделах конторы — найти и сдать на склад. За полный комплект — денежная премия и срочный выпуск LuzBet TV."),
      h("li", {}, "Слово «дедлайн» до 9 января заменить словом «куранты»."),
      h("li", {}, "Кассе не подкручивать исходы даже в честь праздника. Проверку возложить на каждого (раздел «Честность»)."),
      h("li", {}, "Контроль за исполнением приказа возложить на Деда Мороза (внештатно, без оплаты, но с подарками).")),
    h("div", { class: "ny-order-sign" },
      h("div", {}, "Директор конторы ", h("span", { class: "ny-order-line" }, "/подпись неразборчива/")),
      h("div", { class: "ny-stamp", "aria-hidden": "true" }, h("span", {}, "ЛУЗБЕТ"), h("small", {}, "ДЛЯ ПРИКАЗОВ"))),
    h("button", { class: "btn primary block", type: "button", onclick: () => { write(ORDER_KEY, "1"); m.close(); } }, "С приказом ознакомлен(а)")),
    { onClose: () => write(ORDER_KEY, "1") });
}

// ---------- Мандарины: 12 штук по разделам. Учёт — на сервере (rpc_ny_mandarin), здесь только кэш ----------
const MAND_KEY = "lb-ny-mandarins", MAND_WON_KEY = "lb-ny-mandarin-won";
const MAND_ROUTES = ["lobby", "mines", "rating", "history", "fairness", "office", "profile", "roulette", "blackjack", "plinko", "crash", "dice"];
const RANKS = [[1, "Стажёр по цитрусовым"], [3, "Младший инспектор мандаринов"], [6, "Старший кладовщик праздника"], [9, "Заведующий цитрусовым складом"], [12, "Главный мандариновый аудитор конторы"]];
const FOUND_LINES = [
  "Мандарин изъят и оприходован.", "Склад благодарит за бдительность.", "Найден мандарин. Кожура сдаётся отдельно.",
  "Инвентаризация пополнилась на один цитрус.", "Мандарин прятался от бухгалтерии. Не помогло.", "Мандарин был проверен по сиду. Честный.",
];
export function mandarins() { try { return JSON.parse(read(MAND_KEY) || "[]").filter((x) => Number.isInteger(x)); } catch { return []; } }
export function mandarinRank(n = mandarins().length) { return [...RANKS].reverse().find(([k]) => n >= k)?.[1] || null; }
function saveMandarins(st) {
  if (Array.isArray(st?.spots)) write(MAND_KEY, JSON.stringify(st.spots));
  if (st && "won" in st) write(MAND_WON_KEY, st.won ? JSON.stringify(st.won) : null);
}
// Сверяет кэш с сервером (вход, смена браузера). Ошибки молча: это украшение.
export async function syncMandarins() {
  if (!nyActive()) return;
  try { saveMandarins(await rpc("rpc_ny_mandarins")); } catch { /* без связи живём на кэше */ }
}
export function mandarinPrize() { try { return JSON.parse(read(MAND_WON_KEY) || "null"); } catch { return null; } }
const money = (n) => Number(n).toLocaleString("ru-RU").replace(/,/g, " ");

export function placeMandarin(view, main, toast, app) {
  if (!nyActive() || !main) return;
  const id = MAND_ROUTES.indexOf(view);
  const got = mandarins();
  if (id < 0 || got.includes(id) || got.length >= 12 || Math.random() > 0.55) return;
  const m = h("button", { class: "ny-mandarin-find", type: "button", title: "Что это там оранжевое?", "aria-label": "Спрятанный мандарин" });
  m.style.top = 30 + Math.random() * 55 + "%";
  m.style[Math.random() < 0.5 ? "left" : "right"] = 4 + Math.random() * 10 + "px";
  const drop = () => { m.classList.add("taken"); setTimeout(() => m.remove(), 500); };
  m.addEventListener("click", async () => {
    if (m.disabled) return;
    m.disabled = true;
    let st;
    try { st = await rpc("rpc_ny_mandarin", { p_spot: id }); }
    catch (e) {
      saveMandarins(e?.extra);
      if (e?.code === "too_fast") { drop(); return toast("🍊 Мандарин выскользнул: склад принимает не чаще одного раза в 15 секунд. Он ещё вернётся.", ""); }
      if (e?.code === "not_season") { drop(); return toast("🍊 Мандарины ещё не завезли: сезон открывается 1 декабря.", ""); }
      m.disabled = false;
      return toast(e?.message || "Склад не отвечает. Мандарин подождёт.", "error");
    }
    saveMandarins(st);
    drop();
    const n = st.spots.length, rank = RANKS.find(([k]) => k === n);
    if (st.awarded && st.won) {
      if (Number.isFinite(Number(st.balance))) app?.setBalance?.(Number(st.balance));
      toast(`🍊 Все 12 мандаринов! Премия ${money(st.won.prize)} ЛК зачислена на счёт` +
        (st.won.place === 1 ? " — вы первый в конторе." : ` — вы ${st.won.place}-й в конторе.`) +
        ` Звание: «${RANKS[RANKS.length - 1][1]}». Срочный выпуск LuzBet TV уже готовится.`, "ok");
      burst(innerWidth * 0.3, innerHeight / 3, 70); setTimeout(() => burst(innerWidth * 0.7, innerHeight / 3, 70), 300);
      return;
    }
    toast(`🍊 ${FOUND_LINES[Math.floor(Math.random() * FOUND_LINES.length)]} Собрано ${n} из 12.` + (rank ? ` Присвоено звание: «${rank[1]}».` : "") +
      (n === 11 ? " Остался последний — за полный комплект положена премия." : ""), "ok");
  });
  main.style.position ||= "relative";
  main.appendChild(m);
}

// ---------- Праздничные эффекты: хлопушка на выигрыш, снежок на проигрыш (только картинка) ----------
const CONFETTI = ["#d8343f", "#f2c14e", "#3fae6b", "#4f8fe0", "#f08a1c", "#eef4ff"];
export function burst(x, y, count = 36) {
  if (reduced()) return;
  const layer = h("div", { class: "ny-fx", "aria-hidden": "true" });
  for (let i = 0; i < count; i++) {
    const p = document.createElement("span");
    const a = Math.random() * Math.PI * 2, d = 80 + Math.random() * 220;
    p.className = "ny-confetti" + (i % 5 === 0 ? " star" : "");
    p.style.left = x + "px"; p.style.top = y + "px";
    p.style.setProperty("--dx", Math.cos(a) * d + "px");
    p.style.setProperty("--dy", Math.sin(a) * d - 60 + "px");
    p.style.setProperty("--r", Math.random() * 720 - 360 + "deg");
    p.style.background = CONFETTI[i % CONFETTI.length];
    p.style.animationDelay = Math.random() * 0.12 + "s";
    layer.appendChild(p);
  }
  document.body.appendChild(layer);
  setTimeout(() => layer.remove(), 1800);
}
function snowball() {
  if (reduced()) return;
  const s = h("div", { class: "ny-snowball", "aria-hidden": "true" });
  s.style.left = 15 + Math.random() * 70 + "%";
  s.style.top = 20 + Math.random() * 50 + "%";
  document.body.appendChild(s);
  setTimeout(() => s.remove(), 2200);
}
export function nyCelebrate(net, bet) {
  if (!nyActive()) return;
  if (net > 0 && net >= 4 * Math.max(1, bet)) { burst(innerWidth * 0.3, innerHeight * 0.45); setTimeout(() => burst(innerWidth * 0.7, innerHeight * 0.4), 250); }
  else if (net > 0 && Math.random() < 0.35) burst(innerWidth * (0.3 + Math.random() * 0.4), innerHeight * 0.5, 18);
  else if (net < 0 && Math.random() < 0.25) snowball();
}

// ---------- Зимний «эксперт» и загрузки ----------
const NY_WIN = [
  "Дед Мороз подтвердил: подарок по сиду, без блата.", "Выигрыш оприходован. Мандарины — за счёт заведения.",
  "Касса плачет, но под ёлкой.", "Оливье подождёт. Удача — нет.", "Снегурочка записала вас в список хороших мальчиков и девочек.",
  "Бухгалтерия срочно ищет, на что списать праздник.",
];
const NY_LOSS = [
  "Деньги ушли на ёлку конторы. Спасибо за вклад в атмосферу.", "Дед Мороз видел. Дед Мороз всё запишет.",
  "Считайте это подарком кассе. Касса растрогана.", "Минус в декабре не считается — это предновогодняя оптимизация.",
  "Снежок в лицо от вероятности. Бывает.", "Мандарины не вернут ставку, но поднимут настроение.",
];
export function nyLine(net) {
  if (!nyActive() || Math.random() > 0.35 || net === 0) return null;
  const list = net > 0 ? NY_WIN : NY_LOSS;
  return list[Math.floor(Math.random() * list.length)];
}
const LOADERS = ["Касса пересчитывает мандарины…", "Дед Мороз сверяет сиды…", "Размораживаем кассу…", "Достаём гирлянду из коробки 1987 года…", "Снегурочка ищет ключ от сейфа…"];
export function nyLoading() { return nyActive() ? LOADERS[Math.floor(Math.random() * LOADERS.length)] : null; }
