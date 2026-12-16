import { directorEpisode } from "./director-week.mjs?v=2";
// LuzBet TV — простой эфир: заставка шоу, печатная машинка, затухание, паузы, Breaking + повтор, гэги ведущего.
// Время задаёт сервер (started_at/ends_at кадра); клиент только рисует.
import { drawReplay } from "./show-replay.js?v=3";
import { shopTickerLines, shopIncomeLine } from "../assets/js/shop-logic.mjs?v=2.8.1";
import { shopPerson } from "./shop.js?v=3";

const $ = (id) => document.getElementById(id);
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const CPS = 24; // скорость печати, символов в секунду
const FADE = 10; // медленное затухание в конце части, секунд
const ACCENTS = {
  news: "#dbb66b", times: "#e7c995", finance: "#85d7be", science: "#91c9ff", weather: "#9bdcff", investigation: "#d2b0f9",
  court: "#e0c59b", shopping: "#ffb6ce", awards: "#ffe09a", sport: "#a6d792", evening: "#c3b8ef", breaking: "#ff7979",
};
const TICKER_LINES = [
  "Все суммы — виртуальные ЛК",
  "Бухгалтерия напоминает: обед — это тоже инвестиция",
  "Курс ЛК стабилен, как реплика после рестарта",
  "Синоптики обещают ясную погоду в кластере",
  "Бухгалтерия просит не стучать по телевизору",
  "Ведущий выходит в эфир каждый час",
];

// Гэги ведущего. Каталог расширяется через host.json → "gags" (см. tv/CODEX-POSES.md).
const DEFAULT_GAGS = [
  { id: "counting", frames: ["assets/reactions/counting.webp"], seconds: 6, when: ["hold", "gap", "win"] },
  { id: "phone", frames: ["assets/reactions/phone.webp"], seconds: 6, when: ["hold", "gap"] },
  { id: "thinking", frames: ["assets/reactions/thinking.webp"], seconds: 5, when: ["hold", "gap"] },
  { id: "reading", frames: ["assets/reactions/reading.webp"], seconds: 6, when: ["gap"] },
  { id: "confused", frames: ["assets/reactions/confused.webp"], seconds: 5, when: ["hold", "loss"] },
  { id: "office-chaos", frames: ["assets/reactions/office-chaos.webp"], seconds: 5, when: ["gap"] },
  { id: "sleeping", frames: ["assets/reactions/sleeping.webp"], seconds: 6, when: ["gap"] },
  { id: "celebration", frames: ["assets/reactions/celebration.webp"], seconds: 6, when: ["win"] },
  { id: "facepalm", frames: ["assets/reactions/facepalm.webp"], seconds: 5, when: ["loss"] },
];

// Порядок важен: ротация применяется только к первому доступному контексту.
export const GAG_FALLBACKS = {
  think: ["hold"], win: ["hold"], bigwin: ["win", "hold"],
  loss: ["hold"], bigloss: ["loss", "hold"], broke: ["bigloss", "loss", "hold"],
  rescue: ["loss", "hold"], quiz: ["hold"], challenge: ["hold"],
  breaking: ["win", "hold"], order: ["hold"],
  morning: ["gap"], evening: ["gap"], friday: ["gap"], season: ["gap"],
};

function inGagSeason(g, date) {
  const { from, until } = g;
  if (from && until && from > until) return date >= from || date <= until;
  return (!from || date >= from) && (!until || date <= until);
}

export function gagContext(base, { hour, wd, season = false, random = Math.random } = {}) {
  if (base !== "gap") return base;
  let roll = random();
  for (const [eligible, context, probability] of [
    [season, "season", 1 / 4],
    [wd === 5, "friday", 1 / 4],
    [hour >= 9 && hour < 11, "morning", 1 / 3],
    [hour >= 17 && hour < 19, "evening", 1 / 3],
  ]) {
    if (!eligible) continue;
    if (roll < probability) return context;
    roll -= probability;
  }
  return base;
}

export function gagCandidates(catalog, base, now, forcedId, random) {
  if (!catalog.length) return [];
  const local = nicosia(now);
  const available = catalog.filter((g) => inGagSeason(g, local.date));
  const forced = forcedId && available.find((g) => g.id === forcedId);
  if (forced) return [forced];
  const season = available.some((g) => g.when.includes("season") && (g.from || g.until));
  const context = gagContext(base, { ...local, season, random });
  for (const key of [context, ...(GAG_FALLBACKS[context] || [])]) {
    const matches = available.filter((g) => g.when.includes(key));
    if (matches.length) return matches;
  }
  return [];
}

let poses = {}, gags = DEFAULT_GAGS, frame = null, serverNow = () => Date.now(), loop = 0, lastKey = "", gag = null, nextGagAt = 0;
let typedPart = -1, gapGagDone = -1, cueKey = "", shoutoutLead = 0, blinkAt = 0, office = false, emoPose = null;

// ── Эмоции ведущего ─────────────────────────────────────────────────────────
// Эмоция → список поз. Codex добавляет новые позы в host.json и дописывает их id в host.json → "emotions";
// здесь только запасной вариант на уже нарисованных позах. Поза берётся, только если она есть в host.json.
export const EMO_DEFAULT = {
  think: ["analyst", "calculator", "professor", "detective"],
  win: ["laughing", "awards"],
  bigwin: ["shocked", "awards"],
  loss: ["disappointed", "tired"],
  bigloss: ["crisis", "emergency"],
  broke: ["bankruptcy"],
  even: ["desk"],
  rescue: ["director"],
};
const BIG = 300;
// Какая эмоция у ведущего в данный момент «Ставки ведущего».
export function hostEmotion(hb, tl) {
  if (!hb || !tl) return null;
  if (tl.phase === "intro") return hb.rescued ? "rescue" : null;
  if (tl.phase === "bet") {
    const b = hb.bets?.[tl.i];
    if (!b) return null;
    if (tl.sub === "think") return "think";
    const net = Number(b.net) || 0, bet = Number(b.bet) || 0;
    if (net > 0) return net >= BIG || (bet > 0 && net >= bet * 3) ? "bigwin" : "win";
    if (net < 0) return Number(b.balance) < 100 ? "broke" : -net >= BIG ? "bigloss" : "loss";
    return "even";
  }
  if (tl.phase === "outro") {
    const seg = Number(hb.segment_net) || 0;
    if (seg > 0) return seg >= BIG ? "bigwin" : "win";
    if (seg < 0) return Number(hb.after?.balance) < 100 ? "broke" : seg <= -BIG ? "bigloss" : "loss";
    return "even";
  }
  return null;
}
// Поза для эмоции: стабильная внутри одной реплики (seed), только из нарисованных.
export function emotionPose(emo, seed, table = poses) {
  if (!emo) return null;
  const list = (Array.isArray(table?.emotions?.[emo]) ? table.emotions[emo] : EMO_DEFAULT[emo] || []).filter((p) => table?.[p]?.idle);
  if (!list.length) return null;
  let h = 0;
  for (const ch of String(seed)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return list[h % list.length];
}

export function configureShow(hostJson, nowFn, isOffice) {
  poses = hostJson || {};
  // Временно без кошки: гэги с котом не показываются, даже если их добавят в host.json.
  const custom = Array.isArray(hostJson?.gags) ? hostJson.gags.filter(validGag)
    .filter((g) => !/cat|businka|kitten/.test(g.id + g.frames.join())) : [];
  gags = custom.concat(DEFAULT_GAGS.filter((d) => !custom.some((g) => g.id === d.id)));
  serverNow = nowFn || serverNow;
  office = !!isOffice;
}
const validGag = (g) => g && typeof g.id === "string" && /^[a-z0-9_-]+$/.test(g.id) && Array.isArray(g.when) && Array.isArray(g.frames) && g.frames.length && g.frames.every((f) => /^assets\/[a-z0-9/_-]+\.webp$/.test(f));

function posePath(p, state) {
  const x = poses[p]?.[state] || poses[p]?.idle || poses.desk?.[state] || poses.desk?.idle;
  return typeof x === "string" && /^assets\/host\/[a-z-]+\.webp$/.test(x) ? x : null;
}
const cache = new Map();
export function preload(path) {
  if (!path) return Promise.resolve(false);
  if (!cache.has(path)) {
    if (cache.size > 60) cache.delete(cache.keys().next().value);
    cache.set(path, new Promise((ok) => {
      const im = new Image();
      const t = setTimeout(() => ok(false), 12000);
      im.onload = () => (clearTimeout(t), ok(true));
      im.onerror = () => (clearTimeout(t), cache.delete(path), ok(false));
      im.src = path;
    }));
  }
  return cache.get(path);
}
function setSrc(el, path) {
  if (el && path && el.getAttribute("src") !== path) el.src = path;
}

// ── Таймлайн ────────────────────────────────────────────────────────────────
export function timeline(f, now) {
  const s = f.show, n = s.parts.length;
  const left = (Date.parse(f.ends_at) - now) / 1000;
  const t = Math.max(0, f.duration - left);
  if (t < s.title_seconds) return { phase: "title", t, left };
  let x = t - s.title_seconds;
  for (let i = 0; i < n; i++) {
    if (x < s.part_seconds) return { phase: "part", index: i, t: x, len: s.part_seconds, left };
    x -= s.part_seconds;
    if (i < n - 1) {
      if (x < s.gap_seconds) return { phase: "gap", index: i, t: x, len: s.gap_seconds, left };
      x -= s.gap_seconds;
    }
  }
  return { phase: "done", t, left };
}

function nicosia(ms) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Nicosia", year: "numeric", month: "2-digit", day: "2-digit", weekday: "short", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { day: p.year + p.month + p.day, date: p.month + "-" + p.day, hour: Number(p.hour) % 24, wd: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(p.weekday) + 1 };
}
const WD = ["", "в понедельник", "во вторник", "в среду", "в четверг", "в пятницу", "в субботу", "в воскресенье"];
export function nextShowLabel(settings, nowMs) {
  const st = settings?.show_starts ?? 9, en = settings?.show_ends ?? 18, days = settings?.show_weekdays || [1, 2, 3, 4, 5];
  const today = nicosia(nowMs), tomorrow = nicosia(nowMs + 86400e3);
  const first = Math.ceil(nowMs / 3600e3) * 3600e3;
  for (let k = 0; k < 24 * 8; k++) {
    const x = nicosia(first + k * 3600e3);
    if (x.hour >= st && x.hour <= en && days.includes(x.wd)) {
      const hh = String(x.hour).padStart(2, "0") + ":00";
      if (x.day === today.day) return "в " + hh;
      if (x.day === tomorrow.day) return "завтра в " + hh;
      return WD[x.wd] + " в " + hh;
    }
  }
  return "скоро";
}

export function tickerFor(f, settings, nowMs) {
  const next = "Следующий выпуск с ведущим " + nextShowLabel(settings, nowMs);
  const ch = settings?.challenge;
  const chLine = ch?.title ? (ch.won ? "🏆 Челлендж часа «" + ch.title + "» выполнен" + (office && ch.winner ? ": " + String(ch.winner).slice(0, 40) : "") : "🎯 Челлендж часа: " + ch.title + " — +" + money(ch.reward) + " ЛК первому" + (ch.min_bet > 1 ? " (ставка от " + money(ch.min_bet) + " ЛК)" : "")) : null;
  const lines = (f?.show ? ["В эфире: " + f.show.title, ...TICKER_LINES.slice(0, 3)] : [next, ...TICKER_LINES]);
  const localTime = nicosia(nowMs || Date.now());
  const episode = directorEpisode(localTime.day,localTime.hour);
  if (episode) lines.splice(1,0,episode.title+" — "+episode.ticker);
  if (chLine) lines.splice(1, 0, chLine);
  lines.splice(1, 0, ...shopTickerLines(settings?.ticker_custom, office));
  const income = shopIncomeLine(settings?.host);
  if (income) lines.splice(1, 0, income);
  const sponsor = office && settings?.shop_sponsor?.author?.name;
  if (sponsor) lines.splice(1, 0, "📺 Эфир спонсирует: " + String(sponsor).slice(0, 40));
  if (settings?.egg_word && Math.floor((nowMs || Date.now()) / 30000) % 5 === 0)
    lines.splice(1, 0, "Слово дня для внимательных: " + String(settings.egg_word).slice(0, 40));
  return lines.join("    •    ") + "    •    ";
}

// ── Заставка шоу ────────────────────────────────────────────────────────────
function titleCard(title, intro, sub) {
  let el = $("titlecard");
  if (!el) {
    el = document.createElement("div");
    el.id = "titlecard";
    el.innerHTML = '<img alt=""><div class="tc-inner"><small></small><h1></h1><span></span></div>';
    $("screen").append(el);
  }
  setSrc(el.querySelector("img"), "assets/intros/" + intro + ".webp");
  el.querySelector("small").textContent = sub;
  el.querySelector("h1").textContent = title;
  el.querySelector("span").textContent = new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Nicosia", hour: "2-digit", minute: "2-digit" }).format(new Date(serverNow()));
  el.classList.remove("out");
  el.hidden = false;
  return el;
}
function hideTitle(fadeOut = true) {
  const el = $("titlecard");
  if (!el || el.hidden) return;
  if (!fadeOut || reduced) el.hidden = true;
  else if (!el.classList.contains("out")) {
    el.classList.add("out");
    setTimeout(() => el.classList.contains("out") && (el.hidden = true), 900);
  }
}
// Короткая заставка перед статистикой.
export function dashboardIntro(f) {
  const age = (serverNow() - Date.parse(f.started_at)) / 1000;
  if (f.resumed || age > 4 || age < -2) return;
  titleCard("Цифры часа", "finance", "LUZBET TV · БЮРО СТАТИСТИКИ");
  setTimeout(() => hideTitle(), Math.max(800, (4 - age) * 1000));
}

// ── Отрисовка кадра ─────────────────────────────────────────────────────────
export async function renderShow(f) {
  // Офисный экран: в срочной новости вместо «Игрок» — имя героя.
  if (office && f.kind === "breaking" && Array.isArray(f.office?.parts) && f.office.parts.length) f = { ...f, show: { ...f.show, parts: f.office.parts } };
  frame = f;
  const s = f.show, breaking = f.kind === "breaking";
  const pose = s.pose || "desk";
  const studio = breaking ? "breaking" : /^[a-z-]+$/.test(s.studio || "") ? s.studio : studioFor(s.program);
  const ok = await Promise.all([
    preload("assets/studios/" + studio + ".webp"),
    preload(posePath(pose, "idle")),
    preload("assets/intros/" + s.intro + ".webp"),
    ...["talk", "talkWide", "blink"].map((k) => preload(posePath(pose, k))),
  ]);
  if (frame !== f) return false;
  if (!ok[0] || !ok[1]) return false;
  for (const g of gags) if (g.when.some((w) => (breaking ? ["win", "loss"] : ["hold", "gap"]).includes(w))) g.frames.forEach((p) => void preload(p));

  document.body.classList.add("show");
  document.body.classList.toggle("breaking", breaking);
  document.body.classList.toggle("news", !breaking);
  document.body.classList.toggle("hostbet", !!s.hostbet);
  hbKey = hbGagKey = qzKey = "";
  $("screen").style.setProperty("--accent", ACCENTS[breaking ? "breaking" : s.program] || ACCENTS.news);
  setSrc($("studio"), "assets/studios/" + studio + ".webp");
  setSrc($("host"), posePath(pose, "idle"));
  $("studio").hidden = $("host").hidden = false;
  $("channel").textContent = breaking ? "СРОЧНО" : s.title.toUpperCase();
  document.querySelector("footer b").textContent = breaking ? "LUZBET • СРОЧНО" : "LUZBET • САТИРА";
  const cap = $("caption");
  cap.hidden = false;
  cap.classList.remove("fading", "gone");
  $("headline").textContent = headlineFor(f);
  personBadge(f);
  shopCredits(s);
  $("headline").hidden = !!document.getElementById("showPerson");
  $("speech").textContent = "";
  $("kicker").textContent = "";
  const rp = $("show-replay");
  if (rp) rp.remove();
  $("hbStats")?.remove();
  $("quizBox")?.remove();
  if (breaking && f.replay) {
    const box = document.createElement("div");
    box.id = "show-replay";
    cap.append(box);
    drawReplay(box, f.replay, serverNow);
  }
  // Подгонка шрифта: для срочной — по самому длинному тексту, для шуток — заново на каждую шутку (см. step).
  const longest = s.parts.reduce((a, b) => (b.length > a.length ? b : a), "");
  fitCaption(breaking ? longest : s.parts[0] || "");
  const sp = $("speech");
  sp.textContent = "";
  typedPart = -1;
  gapGagDone = -1;
  gag = null;
  hideGag(false);
  nextGagAt = serverNow() + rand(35, 70) * 1000;
  lastKey = cueKey = "";
  shoutoutLead = 0;
  if (!loop) loop = setInterval(step, 80);
  step();
  return true;
}

// Подбирает размер шрифта так, чтобы заголовок + весь текст поместились в плашку.
// Меряем с прижатием к верху: при justify-content:center переполнение уходит вверх
// и не попадает в scrollHeight — из-за этого раньше длинные шутки обрезались снизу.
const FIT_STEPS = [1, 0.94, 0.88, 0.82, 0.76, 0.7, 0.65, 0.6, 0.55, 0.5, 0.46, 0.42];
function fitCaption(text) {
  const cap = $("caption"), sp = $("speech"), hl = $("headline");
  if (!cap || !sp) return;
  const breaking = document.body.classList.contains("breaking");
  cap.classList.remove("compact");
  sp.style.fontSize = hl.style.fontSize = "";
  const baseSp = parseFloat(getComputedStyle(sp).fontSize) || 0;
  const baseHl = parseFloat(getComputedStyle(hl).fontSize) || 0;
  const cw = $("screen").clientWidth / 100 || 1;
  const keep = { j: cap.style.justifyContent, o: cap.style.overflow, t: sp.textContent };
  cap.style.justifyContent = "flex-start";
  cap.style.overflow = "hidden";
  sp.textContent = text;
  const fits = () => cap.scrollHeight <= cap.clientHeight + 1;
  for (const k of FIT_STEPS) {
    sp.style.fontSize = (baseSp * k) / cw + "cqw";
    // Заголовок ужимаем мягче текста, но тоже ужимаем.
    if (!breaking) hl.style.fontSize = (baseHl * Math.min(1, 0.35 + k * 0.65)) / cw + "cqw";
    if (fits()) break;
  }
  if (breaking && !fits()) cap.classList.add("compact");
  cap.style.justifyContent = keep.j;
  cap.style.overflow = keep.o;
  sp.textContent = keep.t;
}

export function stopShow() {
  frame = null;
  clearInterval(loop);
  loop = 0;
  hideTitle(false);
  hideGag(false);
  $("nextchip")?.setAttribute("hidden", "");
  $("show-replay")?.remove();
  document.body.classList.remove("show", "hostbet");
  document.getElementById("showPerson")?.remove();
  $("hbStats")?.remove();
  $("quizBox")?.remove();
  $("shopCredits")?.remove();
  const cap = $("caption");
  if (cap) cap.classList.remove("fading", "gone", "compact");
  for (const id of ["speech", "headline"]) { const el = $(id); if (el) el.style.fontSize = ""; }
}

function studioFor(program) {
  return { times: "newspaper", finance: "finance", science: "laboratory", weather: "weather", investigation: "investigation", court: "director", shopping: "news", awards: "awards", sport: "sports", evening: "evening" }[program] || "news";
}
// Фото героя срочной новости: файлы сайта assets/avatars, список — index.json (по имени из профиля).
let avatarIndex = null;
fetch("../assets/avatars/index.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : {})).then((m) => { avatarIndex = m || {}; }).catch(() => { avatarIndex = {}; });
function personBadge(f) {
  document.getElementById("showPerson")?.remove();
  const name = f.kind === "breaking" && office && f.office?.name ? String(f.office.name).slice(0, 40) : null;
  if (!name) return;
  const s = f.show, entry = Object.values(avatarIndex || {}).find((a) => a && a.name === name);
  const el = document.createElement("div");
  el.id = "showPerson";
  el.className = s.mandarins ? "mandarins" : s.win ? "win" : "loss";
  const ph = document.createElement("div");
  ph.className = "sp-photo";
  ph.textContent = name.split(/\s+/).slice(0, 2).map((x) => x[0] || "").join("").toUpperCase();
  if (entry?.file) {
    const im = new Image();
    im.alt = ""; im.decoding = "async";
    im.onerror = () => im.remove();
    im.src = "../assets/avatars/" + entry.file + "?v=" + (entry.v || 1);
    ph.append(im);
  }
  const txt = document.createElement("div");
  txt.className = "sp-text";
  const nm = document.createElement("b"); nm.textContent = name;
  const tag = document.createElement("span");
  tag.textContent = s.mandarins ? "🍊 12 из 12 · +" + s.amount + " ЛК" : (s.win ? "+" : "−") + s.amount + " ЛК" + (s.game_name ? " · " + s.game_name : "");
  txt.append(nm, tag);
  el.append(ph, txt);
  $("caption").prepend(el);
}
function shopCredits(show) {
  $("shopCredits")?.remove();
  if (!office) return;
  const credits = document.createElement("div");
  credits.id = "shopCredits";
  if (show.shoutout?.author && show.shoutout?.target) {
    credits.append("От ", shopPerson(show.shoutout.author, { title: true }), " → ", shopPerson(show.shoutout.target, { title: true }));
  } else if (show.shop_credits?.length) {
    credits.append("По заказу: ");
    for (const order of show.shop_credits) credits.append(shopPerson(order.author, { photo: false }));
  } else return;
  $("caption").append(credits);
}
function headlineFor(f) {
  const s = f.show;
  if (f.kind !== "breaking") return s.headline;
  const name = office && f.office?.name ? String(f.office.name).slice(0, 40) : null;
  if (!name) return s.headline;
  if (s.mandarins) return name + ": 12 из 12 мандаринов! +" + s.amount + " ЛК";
  return name + ": " + (s.win ? "+" : "−") + s.amount + " ЛК";
}
const rand = (a, b) => a + Math.random() * (b - a);

function step() {
  if (document.hidden || !frame) return;
  if (frame.show.hostbet) return hostbetStep();
  if (frame.show.quiz) return quizStep();
  const f = frame, s = f.show, now = serverNow(), tl = timeline(f, now), breaking = f.kind === "breaking";
  emoPose = breaking ? emotionPose(s.win === false ? "bigloss" : "bigwin", f.id) : null;
  const cap = $("caption");
  // Заставка
  if (tl.phase === "title") {
    if (lastKey !== "title") {
      const orderedBy = office ? (s.shop_credits || []).map((order) => order.author?.name).filter(Boolean) : [];
      titleCard(s.title, s.intro, breaking ? "LUZBET TV · ЭКСТРЕННЫЙ ВЫПУСК"
        : orderedBy.length ? "ПО ЗАКАЗУ: " + [...new Set(orderedBy)].join(" · ")
        : office && live?.shop_sponsor?.author?.name ? "ПРИ ПОДДЕРЖКЕ: " + String(live.shop_sponsor.author.name).slice(0, 40).toUpperCase() : "LUZBET TV ПРЕДСТАВЛЯЕТ");
      cap.classList.add("gone");
    }
    lastKey = "title";
    if (gag) playGag(now); else host("idle");
    return;
  }
  hideTitle();
  if (tl.phase === "part") {
    const key = "part" + tl.index;
    if (lastKey !== key) {
      cap.classList.remove("gone", "fading");
      $("nextchip")?.setAttribute("hidden", "");
      $("kicker").textContent = breaking
        ? "СРОЧНО · " + (s.game_name || "LuzBet")
        : s.title + (s.parts.length > 1 ? (Array.isArray(s.headlines) ? " · шутка " : " · часть ") + (tl.index + 1) + " из " + s.parts.length : "");
      if (!breaking && Array.isArray(s.headlines) && s.headlines[tl.index]) $("headline").textContent = s.headlines[tl.index];
      if (!breaking) {
        const sp0 = $("speech");
        sp0.dataset.full = sp0.dataset.n = "";
        fitCaption(s.parts[tl.index] || "");
      }
      lastKey = key;
    }
    if (tl.index === 0 && tl.t < 3) {
      if (s.shoutout) {
        if (cueGag("order", now, key)) shoutoutLead = tl.t + (gag.g.seconds || 5);
      } else if (breaking && s.win === true) cueGag("breaking", now, key);
    }
    const text = s.parts[tl.index] || "";
    const speechTime = tl.index === 0 ? tl.t - shoutoutLead : tl.t;
    const typing = !reduced && speechTime < text.length / CPS + 0.8;
    const shown = reduced ? text.length : Math.min(text.length, Math.floor(Math.max(0, speechTime - 0.4) * CPS));
    const sp = $("speech");
    const want = text.slice(0, shown);
    if (sp.dataset.full !== text || sp.dataset.n !== String(shown)) {
      sp.dataset.full = text;
      sp.dataset.n = String(shown);
      sp.textContent = want;
      if (shown < text.length) {
        const c = document.createElement("i");
        c.className = "caret";
        sp.append(c);
        const ghost = document.createElement("span");
        ghost.className = "ghost";
        ghost.textContent = text.slice(shown);
        sp.append(ghost);
      }
    }
    // Медленное затухание в конце части (у Breaking — нет, держится весь кадр).
    if (!breaking && !s.shoutout && tl.len - tl.t <= FADE) cap.classList.add("fading");
    if (gag) playGag(now);
    else if (typing) host("talk");
    else gagOrIdle(breaking ? (s.win ? "win" : "loss") : "hold", now);
    return;
  }
  if (tl.phase === "gap") {
    if (lastKey !== "gap" + tl.index) {
      cap.classList.add("gone");
      cap.classList.remove("fading");
      lastKey = "gap" + tl.index;
    }
    chip(tl.len - tl.t);
    if (gapGagDone !== tl.index && tl.t > 8) {
      gapGagDone = tl.index;
      const localTime = nicosia(now);
      const episode = directorEpisode(localTime.day,localTime.hour);
      if (episode && !gag && tl.len-tl.t >= episode.seconds && lastEpisode !== episode.key) {
        if (startGag("gap", now, null, null, episode)) lastEpisode = episode.key;
      } else if (!gag) startGag("gap", now);
    }
    gagOrIdle(null, now);
    return;
  }
  cap.classList.add("fading");
  host("idle");
}

function chip(seconds) {
  let el = $("nextchip");
  if (!el) {
    el = document.createElement("div");
    el.id = "nextchip";
    $("screen").append(el);
  }
  el.hidden = false;
  const s = Math.max(0, Math.ceil(seconds));
  el.textContent = "Продолжение через " + Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

// ── Ведущий: речь, моргание, гэги ──────────────────────────────────────────
function host(state) {
  if (gag) return;
  const pose = emoPose || frame?.show?.pose || "desk";
  const now = Date.now();
  let st = "idle";
  if (!reduced) {
    if (state === "talk") st = ["talk", "idle", "talkWide", "talk"][Math.floor(now / 160) % 4];
    if (now > blinkAt) {
      if (now < blinkAt + 170) st = "blink";
      else blinkAt = now + rand(3000, 8000);
    }
  }
  const p = posePath(pose, st);
  if (p) {
    cache.has(p) ? setSrc($("host"), p) : (void preload(p), setSrc($("host"), posePath(pose, "idle")));
  }
}
function gagOrIdle(context, now) {
  if (gag) {
    playGag(now);
    return;
  }
  if (context && now >= nextGagAt) startGag(context, now);
  if (!gag) host("idle");
}
// Ротация: берём гэг, который дольше всех не показывали (память — в localStorage телевизора),
// чтобы за несколько выпусков прошли все гэги, а не одни и те же.
function lruPick(kind, list, idOf) {
  let used = {};
  try { used = JSON.parse(localStorage.getItem("tv-lru-" + kind) || "{}"); } catch { used = {}; }
  const min = Math.min(...list.map((x) => used[idOf(x)] || 0));
  const fresh = list.filter((x) => (used[idOf(x)] || 0) === min);
  const pick = fresh[Math.floor(Math.random() * fresh.length)];
  used[idOf(pick)] = Date.now();
  try { localStorage.setItem("tv-lru-" + kind, JSON.stringify(used)); } catch { /* приватный режим */ }
  return pick;
}
const INTROS = ["finance", "luzbet-tv", "news", "times", "evening", "night", "awards", "court", "investigation", "science", "shopping", "sport", "weather", "breaking-news", "technical-break"];
export const pickIntro = () => lruPick("intro", INTROS, (x) => x);
// order — гэг по заказу из магазина ({ id, payload: id гэга, started_at, author }): показывается именно он,
// с плашкой «По заказу: Имя», и идёт от started_at, чтобы все экраны были синхронны.
let lastEpisode = "";
export function startGag(context, now, forcedId, order, episode) {
  if (reduced && !order) return false;
  const list = gagCandidates(gags, context, now, order ? order.payload : forcedId);
  if (!list.length || (order && list[0].id !== order.payload)) return false;
  const g = episode || (order ? list[0] : lruPick("gag", list, (x) => x.id));
  $("directorCaption")?.remove();
  if (episode) {
    const box = document.createElement("aside");
    box.id = "directorCaption";
    box.style.cssText = "position:absolute;bottom:13%;left:5%;width:48%;background:#091523ed;border-left:.35cqw solid #efbd65;padding:1.4cqw;font-size:2cqw;line-height:1.24;z-index:12";
    const title = document.createElement("div");
    title.style.cssText = "font-size:1.2cqw;color:#efbd65;margin-bottom:.6cqw";
    title.textContent = episode.title;
    box.append(title,document.createTextNode(episode.lines[0]));
    $("screen").append(box);
  }
  gag = { g, start: order ? Date.parse(order.started_at) : now, order: order?.id };
  if (order) {
    $("shopGagCredit")?.remove();
    const credit = document.createElement("div");
    credit.id = "shopGagCredit";
    credit.append("🎬 По заказу: ", shopPerson(order.author, { photo: false }));
    $("screen").append(credit);
  }
  g.frames.forEach((p) => void preload(p));
  nextGagAt = now + rand(45, 90) * 1000;
  let el = $("gag");
  if (!el) {
    el = document.createElement("img");
    el.id = "gag";
    el.className = "layer";
    el.alt = "";
    $("host").after(el);
  }
  setSrc(el, g.frames[0]);
  el.classList.toggle("ordered", !!order);
  el.hidden = false;
  requestAnimationFrame(() => el.classList.add("on"));
  $("host").classList.add("under");
  return true;
}

function cueGag(context, now, key) {
  const title = $("titlecard");
  if (cueKey === key || (title && !title.hidden)) return false;
  cueKey = key;
  return startGag(context, now);
}

export function reactToChallenge() {
  const title = $("titlecard");
  if (frame && loop && !$("host").hidden && (!title || title.hidden)) startGag("challenge", serverNow());
}
function playGag(now) {
  const { g, start } = gag;
  const t = (now - start) / 1000;
  if (t >= (g.seconds || 5)) {
    gag = null;
    hideGag(true);
    return;
  }
  if (g.lines && t>=5 && $("directorCaption")) $("directorCaption").lastChild.textContent = g.lines[1];
  if (!reduced && g.frames.length > 1) {
    const i = Math.floor(t * (g.fps || 8)) % g.frames.length;
    setSrc($("gag"), g.loop === false ? g.frames[Math.min(g.frames.length - 1, Math.floor(t * (g.fps || 8)))] : g.frames[i]);
  }
}
function hideGag(fade) {
  $("directorCaption")?.remove();
  $("shopGagCredit")?.remove();
  const el = $("gag");
  $("host")?.classList.remove("under");
  if (!el) return;
  el.classList.remove("on");
  if (!fade) el.hidden = true;
  else setTimeout(() => !el.classList.contains("on") && (el.hidden = true), 450);
}

// Гэг по заказу из магазина: сервер отдаёт очередь в settings, первый заказ показываем один раз.
let orderAnimation = 0, lastOrder = null;
export function syncShopGag(orders, now) {
  const order = office && Array.isArray(orders) ? orders[0] : null;
  if (!order?.id) {
    cancelAnimationFrame(orderAnimation);
    if (gag?.order) { gag = null; hideGag(false); }
    return;
  }
  if (lastOrder === order.id || Date.parse(order.expires_at) <= now) return;
  lastOrder = order.id;
  startGag("order", now, null, order);
  const advance = () => {
    if (gag?.order !== order.id) return;
    playGag(serverNow());
    if (gag?.order === order.id) orderAnimation = requestAnimationFrame(advance);
  };
  if (gag?.order) orderAnimation = requestAnimationFrame(advance);
}

// ── «Ставка ведущего»: 5 ставок в одной игре, ~5 минут ─────────────────────
// Ставки уже сыграны на сервере; экран раскрывает их по таймлайну:
// заставка → вступление → по каждой ставке: мысль (0–20 с, на 14-й с — анимация раунда),
// реакция (20 с), мысль вслух (35 с, не в каждой) → итог выпуска. Статистика ведущего видна всё время.
const BET_REPLAY = 14, BET_REACT = 20, BET_MUSE = 35;
// Сколько длится повтор раунда на странице игры (replay.html), с: реакция ведущего — после него.
export function replaySeconds(b) {
  const r = b?.replay || {}, d = r.detail || {};
  switch (r.game) {
    case "crash": { const m = Number(r.multiplier) > 0 ? Number(d.auto) || 1 : Number(d.crash) || 1; return Math.log(Math.max(1, m)) / 0.06 + 4; }
    case "roulette": return 9;
    case "horse": return 8;
    case "plinko": return 5;
    case "dice": return 4;
    case "blackjack": return 8;
    case "higher_lower": return 3 + 1.2 * (Number(d.wins) || 0) + 2;
    default: return 6;
  }
}
export const hbReactAt = (b) => BET_REPLAY + Math.max(6, Math.min(30, replaySeconds(b)));
export const hbMuseAt = (b) => Math.max(BET_MUSE, hbReactAt(b) + 10);
let hbKey = "", hbGagKey = "", hbIntros = {}, hbFrameId = null;
const BET_CARD = 4; // короткая заставка перед каждой ставкой, с
// Повтор «как на сайте»: replay.html в iframe, масштаб 1280×720 → ширина плашки.
let hbGame = { id: null, ready: false, played: false };
globalThis.addEventListener?.("message", (e) => {
  if (e.origin !== location.origin || !e.data || e.data.id !== hbGame.id) return;
  if (e.data.type === "lb-replay-ready") hbGame.ready = true;
});
function gameReplay(cap, b, i) {
  $("show-replay")?.remove();
  hbGame = { id: b.round_id, ready: false, played: false };
  const box = document.createElement("div");
  box.id = "show-replay";
  box.className = "hb-game";
  box.dataset.bet = String(i);
  const fr = document.createElement("iframe");
  fr.title = "Повтор раунда ведущего";
  fr.setAttribute("tabindex", "-1");
  const fx = location.hostname === "127.0.0.1" ? new URLSearchParams(location.search).get("replayFixture") : null; // локальная проверка
  fr.src = "../replay.html?id=" + encodeURIComponent(b.round_id) + "&v=2.6.1" + (fx ? "&fixture=" + encodeURIComponent(fx) : "");
  box.append(fr);
  cap.append(box);
  const fit = () => { fr.style.transform = "scale(" + (box.clientWidth / 1280) + ")"; };
  fit();
  new ResizeObserver(fit).observe(box);
}
function hbIntro(slot) {
  if (hbFrameId !== frame.id) { hbFrameId = frame.id; hbIntros = {}; }
  return hbIntros[slot] || (hbIntros[slot] = pickIntro());
}
export function hostbetTimeline(f, now) {
  const s = f.show, hb = s.hostbet, tm = hb.timing || {};
  const intro = tm.intro || 24, bet = tm.bet || 50, n = hb.bets.length;
  const t = Math.max(0, f.duration - (Date.parse(f.ends_at) - now) / 1000);
  if (t < s.title_seconds) return { phase: "title", t };
  let x = t - s.title_seconds;
  if (x < intro) return { phase: "intro", t: x };
  x -= intro;
  if (x < bet * n) {
    const i = Math.floor(x / bet), tb = x - i * bet;
    const b = hb.bets[i];
    const reactAt = hbReactAt(b), museAt = hbMuseAt(b);
    const sub = tb < reactAt ? "think" : b.musing && tb >= museAt && museAt < bet - 4 ? "musing" : "reaction";
    const from = sub === "think" ? 0 : sub === "reaction" ? reactAt : museAt;
    return { phase: "bet", i, t: tb, sub, st: tb - from, betStart: now - tb * 1000 };
  }
  x -= bet * n;
  return { phase: "outro", t: x };
}
const signed = (n) => (n > 0 ? "+" : n < 0 ? "−" : "") + money(Math.abs(n)) + " ЛК";
const money = (n) => Math.round(Number(n) || 0).toLocaleString("ru-RU").replace(/[ ,]/g, " ");
// Статистика ведущего на момент, когда раскрыто k ставок.
export function hostbetStats(hb, k) {
  const done = hb.bets.slice(0, k), seg = done.reduce((a, b) => a + (Number(b.net) || 0), 0);
  const b0 = hb.before || {}, last = done[done.length - 1];
  return {
    balance: Number(last ? last.balance : b0.balance) || 0,
    segment: seg,
    week: (Number(b0.week) || 0) + seg,
    wins: done.filter((b) => b.net > 0).length,
    played: k,
    total: hb.bets.length,
  };
}
function hbStatsEl(st) {
  let el = $("hbStats");
  if (!el) {
    el = document.createElement("div");
    el.id = "hbStats";
    $("headline").after(el);
  }
  const cells = [
    ["Баланс", money(st.balance) + " ЛК", ""],
    ["В этом выпуске", signed(st.segment), st.segment > 0 ? "up" : st.segment < 0 ? "down" : ""],
    ["За неделю", signed(st.week), st.week > 0 ? "up" : st.week < 0 ? "down" : ""],
    ["Ставки", st.played + " из " + st.total + " · побед " + st.wins, ""],
  ];
  const html = cells.map(([k, v, c]) => `<div class="${c}"><span>${k}</span><b>${v}</b></div>`).join("");
  if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; }
}
function typeInto(text, t) {
  const sp = $("speech");
  const shown = reduced ? text.length : Math.min(text.length, Math.floor(Math.max(0, t - 0.4) * CPS));
  if (sp.dataset.full === text && sp.dataset.n === String(shown)) return shown < text.length;
  sp.dataset.full = text;
  sp.dataset.n = String(shown);
  sp.textContent = text.slice(0, shown);
  if (shown < text.length) {
    const c = document.createElement("i");
    c.className = "caret";
    const ghost = document.createElement("span");
    ghost.className = "ghost";
    ghost.textContent = text.slice(shown);
    sp.append(c, ghost);
  }
  return shown < text.length;
}
function hostbetStep() {
  const f = frame, s = f.show, hb = s.hostbet, now = serverNow(), tl = hostbetTimeline(f, now), cap = $("caption");
  const game = (hb.game_name || "").toUpperCase();
  const emo = hostEmotion(hb, tl);
  emoPose = emotionPose(emo, f.id + ":" + (tl.i ?? tl.phase) + ":" + emo);
  if (tl.phase === "title") {
    if (hbKey !== "title") {
      titleCard(s.title, hbIntro("title"), "LUZBET TV · ВЕДУЩИЙ ИГРАЕТ НА СВОИ");
      cap.classList.add("gone");
      hbKey = "title";
    }
    host("idle");
    return;
  }
  if (tl.phase === "bet" && tl.t < BET_CARD) {
    // Заставка перед ставкой: каждая ставка — со своей картинкой, по кругу через все заставки канала.
    const b = hb.bets[tl.i], k = "card" + tl.i;
    if (hbKey !== k) {
      titleCard("Ставка " + b.n + " из " + hb.bets.length, hbIntro(k), "СТАВКА ВЕДУЩЕГО · " + game + " · «" + (b.strategy || "") + "»");
      cap.classList.add("gone");
      hbKey = k;
    }
    gagOrIdle(null, now);
    return;
  }
  hideTitle();
  let key, text, t, kicker, headline, revealed;
  if (tl.phase === "intro") {
    key = "intro"; text = hb.intro || s.parts[0] || ""; t = tl.t; revealed = 0;
    kicker = "СТАВКА ВЕДУЩЕГО · " + game + (hb.rescued ? " · ФОНД СПАСЕНИЯ +" + money(hb.rescued) + " ЛК" : "");
    headline = hb.bets.length ? hb.bets.length + " " + (hb.bets.length === 1 ? "ставка" : hb.bets.length < 5 ? "ставки" : "ставок") + " · " + (hb.game_name || "") : "Сегодня без ставок";
  } else if (tl.phase === "bet") {
    const b = hb.bets[tl.i];
    key = "bet" + tl.i + ":" + tl.sub;
    text = (tl.sub === "think" ? b.think : tl.sub === "reaction" ? b.reaction : b.musing) || "";
    t = tl.sub === "think" ? tl.st - BET_CARD : tl.st;
    revealed = tl.t >= hbReactAt(b) ? tl.i + 1 : tl.i;
    kicker = game + " · СТАВКА " + b.n + " ИЗ " + hb.bets.length + " · «" + (b.strategy || "") + "»";
    headline = b.bet_text || "";
    const svgReplay = (startAt) => {
      $("show-replay")?.remove();
      if (!b.replay) return;
      const box = document.createElement("div");
      box.id = "show-replay";
      box.dataset.bet = String(tl.i);
      cap.append(box);
      drawReplay(box, b.replay, serverNow, { once: true, startAt, head: "СТАВКА " + b.n + " · " + (b.replay.game_name || hb.game_name || "") });
    };
    const cur = $("show-replay");
    if (!cur || cur.dataset.bet !== String(tl.i)) {
      // Настоящая страница игры с повтором раунда ведущего; если подключились к эфиру поздно — схема.
      if (b.round_id && tl.t < BET_REPLAY - 1) gameReplay(cap, b, tl.i);
      else svgReplay(tl.betStart + BET_REPLAY * 1000);
    } else if (cur.classList.contains("hb-game")) {
      const st = hbGame;
      if (tl.t >= BET_REPLAY && st.ready && !st.played) {
        st.played = true;
        cur.querySelector("iframe")?.contentWindow?.postMessage({ type: "lb-replay-play" }, location.origin);
      } else if (tl.t >= BET_REPLAY + 4 && !st.ready) svgReplay(now - 4000);
    }
  } else if (tl.phase === "outro") {
    key = "outro"; text = hb.outro || ""; t = tl.t; revealed = hb.bets.length;
    kicker = "СТАВКА ВЕДУЩЕГО · ИТОГ ВЫПУСКА";
    headline = "Выпуск: " + signed(hb.segment_net) + " · баланс " + money(hb.after?.balance) + " ЛК";
    if ($("show-replay")) $("show-replay").remove();
  } else {
    cap.classList.add("fading");
    host("idle");
    return;
  }
  hbStatsEl(hostbetStats(hb, revealed));
  if (hbKey !== key) {
    cap.classList.remove("gone", "fading");
    $("nextchip")?.setAttribute("hidden", "");
    $("kicker").textContent = kicker;
    $("headline").textContent = headline;
    const sp = $("speech");
    sp.dataset.full = sp.dataset.n = "";
    fitCaption(text);
    hbKey = key;
  }
  const typing = typeInto(text, t);
  if (tl.phase === "outro" && tl.t > (hb.timing?.outro || 20) - 3) cap.classList.add("fading");
  if (typing) {
    if (gag) playGag(now);
    else host("talk");
    return;
  }
  // Реакция следует за эмоцией. Для мыслей вслух и хвоста ставки используется пауза.
  let gk = key, gctx = emo && emo !== "even" ? emo : "hold";
  if (tl.phase === "bet" && tl.sub === "musing") gctx = "gap";
  if (tl.phase === "bet" && tl.sub === "reaction" && !hb.bets[tl.i].musing && tl.t >= hbMuseAt(hb.bets[tl.i])) { gk = key + ":tail"; gctx = "gap"; }
  if (hbGagKey !== gk && !gag && !(tl.phase === "bet" && tl.sub === "think" && tl.t >= BET_REPLAY)) {
    hbGagKey = gk;
    startGag(gctx, now);
  }
  gagOrIdle(null, now);
}

// ── Викторина ───────────────────────────────────────────────────────────────
// Вопрос и варианты — из кадра (без правильного ответа). Сколько ответили, правильный ответ и победители —
// из settings.quiz, который сервер отдаёт на каждом опросе (setLive). Отвечают на сайте.
let live = null, qzKey = "";
export function setLive(settings) { live = settings || null; }
const LETTERS = ["A", "B", "C", "D"];
const plural = (n, a, b, c) => (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? b : c);
export function quizState(q, lv, now) {
  const opens = Date.parse(q.opens_at), closes = Date.parse(q.closes_at);
  const info = lv?.quiz && lv.quiz.id === q.id ? lv.quiz : null;
  if (now < opens) return { phase: "title" };
  if (now < closes) return { phase: "ask", left: Math.max(0, Math.ceil((closes - now) / 1000)), answers: info?.answers ?? null, t: (now - opens) / 1000 };
  return { phase: "reveal", correct: info && Number.isInteger(info.correct) ? info.correct : null, right: info?.right ?? null,
    answers: info?.answers ?? null, winners: Array.isArray(info?.winners) ? info.winners : null, t: (now - closes) / 1000 };
}
function quizBox(q, st) {
  let el = $("quizBox");
  if (!el) {
    el = document.createElement("div");
    el.id = "quizBox";
    $("headline").after(el);
  }
  const opts = q.options.map((o, i) => {
    const cls = st.phase === "reveal" && st.correct !== null ? (i === st.correct ? "ok" : "no") : "";
    return `<div class="${cls}"><i>${LETTERS[i]}</i><span>${esc(o)}</span></div>`;
  }).join("");
  let foot;
  if (st.phase === "ask") {
    foot = `<b class="qz-timer">0:${String(st.left).padStart(2, "0")}</b><span>Отвечайте на сайте LuzBet · призы ${q.prizes.map((x) => money(x)).join(" / ")} ЛК</span>`
      + (st.answers !== null ? `<em>Ответили: ${st.answers}</em>` : "");
  } else if (st.winners && st.winners.length) {
    const who = (w) => office && w.author ? shopPerson(w.author, { title: true }).outerHTML : office && w.name ? esc(String(w.name).slice(0, 40)) : "Игрок";
    foot = `<span class="qz-win">${st.winners.map((w) => `${w.place}. ${who(w)} <b>+${money(w.reward)}</b>`).join(" · ")}</span>`;
  } else if (st.winners) {
    foot = "<span>Правильно не ответил никто — призы остаются в кассе</span>";
  } else {
    foot = "<span>Подводим итоги…</span>";
  }
  const html = `<div class="qz-opts">${opts}</div><div class="qz-foot">${foot}</div>`;
  if (el.dataset.html !== html) { el.dataset.html = html; el.innerHTML = html; }
}
const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// Текущий вопрос викторины из нескольких: последний открывшийся (до первого — заставка с первым).
export function currentQuiz(s, now) {
  const list = Array.isArray(s.quizzes) && s.quizzes.length ? s.quizzes : [s.quiz];
  let i = 0;
  list.forEach((q, k) => { if (Date.parse(q.opens_at) <= now) i = k; });
  return { q: list[i], i, n: list.length };
}
function quizStep() {
  const f = frame, s = f.show, now = serverNow(), cur = currentQuiz(s, now), q = cur.q, st = quizState(q, live, now), cap = $("caption");
  emoPose = emotionPose(st.phase === "ask" ? "think" : st.correct !== null ? "win" : null, f.id + st.phase);
  if (st.phase === "title") {
    if (qzKey !== "title") {
      titleCard(s.title, s.intro, "LUZBET TV · ВИКТОРИНА" + (cur.n > 1 ? " · " + cur.n + " ВОПРОСА" : "") + " · ПРИЗЫ " + q.prizes.map((x) => money(x)).join(" / ") + " ЛК");
      cap.classList.add("gone");
      qzKey = "title";
    }
    if (gag) playGag(now); else host("idle");
    return;
  }
  hideTitle();
  let text;
  if (st.phase === "ask") text = "Внимание, вопрос! Отвечайте на сайте LuzBet.";
  else if (st.correct === null) text = "Время вышло! Считаем ответы…";
  else {
    const r = st.right ?? 0;
    text = "Правильный ответ — " + LETTERS[st.correct] + ": " + q.options[st.correct] + ". "
      + (r ? "Угадали " + r + " " + plural(r, "человек", "человека", "человек") + " из " + (st.answers ?? r) + "." : "Никто не угадал. Касса довольна.");
  }
  const key = f.id + ":" + q.id + ":" + st.phase + ":" + (st.correct ?? "");
  if ((cur.i === 0 && st.phase === "ask" && st.t < 3) || (st.phase === "reveal" && st.correct !== null)) {
    cueGag("quiz", now, key);
  }
  if (qzKey !== key) {
    cap.classList.remove("gone", "fading");
    $("nextchip")?.setAttribute("hidden", "");
    $("kicker").textContent = "ВИКТОРИНА" + (cur.n > 1 ? " · ВОПРОС " + (cur.i + 1) + " ИЗ " + cur.n : "") + " · " + (st.phase === "ask" ? "ОТВЕЧАЙТЕ НА САЙТЕ" : "ИТОГИ");
    $("headline").textContent = q.question;
    const sp = $("speech");
    sp.dataset.full = sp.dataset.n = "";
    fitCaption(text);
    qzKey = key;
  }
  quizBox(q, st);
  const typing = typeInto(text, st.t);
  if (gag) playGag(now);
  else host(typing ? "talk" : "idle");
}

