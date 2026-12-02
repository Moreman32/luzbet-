// LuzBet TV — простой эфир: заставка шоу, печатная машинка, затухание, паузы, Breaking + повтор, гэги ведущего.
// Время задаёт сервер (started_at/ends_at кадра); клиент только рисует.
import { drawReplay } from "./show-replay.js?v=1";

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

let poses = {}, gags = DEFAULT_GAGS, frame = null, serverNow = () => Date.now(), loop = 0, lastKey = "", gag = null, nextGagAt = 0;
let typedPart = -1, gapGagDone = -1, blinkAt = 0, office = false;

export function configureShow(hostJson, nowFn, isOffice) {
  poses = hostJson || {};
  // Временно без кошки: гэги с котом не показываются, даже если их добавят в host.json.
  if (Array.isArray(hostJson?.gags) && hostJson.gags.length) gags = hostJson.gags.filter(validGag).filter((g) => !/cat|businka|kitten/.test(g.id + g.frames.join())).concat(DEFAULT_GAGS.filter((d) => !hostJson.gags.some((g) => g.id === d.id)));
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
  return { day: p.year + p.month + p.day, hour: Number(p.hour) % 24, wd: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(p.weekday) + 1 };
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
  const lines = f?.show ? ["В эфире: " + f.show.title, ...TICKER_LINES.slice(0, 3)] : [next, ...TICKER_LINES];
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
  const ok = await Promise.all([
    preload("assets/studios/" + (breaking ? "breaking" : studioFor(s.program)) + ".webp"),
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
  $("screen").style.setProperty("--accent", ACCENTS[breaking ? "breaking" : s.program] || ACCENTS.news);
  setSrc($("studio"), "assets/studios/" + (breaking ? "breaking" : studioFor(s.program)) + ".webp");
  setSrc($("host"), posePath(pose, "idle"));
  $("studio").hidden = $("host").hidden = false;
  $("channel").textContent = breaking ? "СРОЧНО" : s.title.toUpperCase();
  document.querySelector("footer b").textContent = breaking ? "LUZBET • СРОЧНО" : "LUZBET • САТИРА";
  const cap = $("caption");
  cap.hidden = false;
  cap.classList.remove("fading", "gone");
  $("headline").textContent = headlineFor(f);
  personBadge(f);
  $("headline").hidden = !!document.getElementById("showPerson");
  $("speech").textContent = "";
  $("kicker").textContent = "";
  const rp = $("show-replay");
  if (rp) rp.remove();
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
  lastKey = "";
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
  document.body.classList.remove("show");
  document.getElementById("showPerson")?.remove();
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
  if (!frame) return;
  const f = frame, s = f.show, now = serverNow(), tl = timeline(f, now), breaking = f.kind === "breaking";
  const cap = $("caption");
  // Заставка
  if (tl.phase === "title") {
    if (lastKey !== "title") {
      titleCard(s.title, s.intro, breaking ? "LUZBET TV · ЭКСТРЕННЫЙ ВЫПУСК" : "LUZBET TV ПРЕДСТАВЛЯЕТ");
      cap.classList.add("gone");
    }
    lastKey = "title";
    host("idle");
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
    const text = s.parts[tl.index] || "";
    const typing = !reduced && tl.t < text.length / CPS + 0.8;
    const shown = reduced ? text.length : Math.min(text.length, Math.floor(Math.max(0, tl.t - 0.4) * CPS));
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
    if (!breaking && tl.len - tl.t <= FADE) cap.classList.add("fading");
    if (typing) host("talk");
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
      startGag("gap", now);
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
  const pose = frame?.show?.pose || "desk";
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
function startGag(context, now) {
  if (reduced) return;
  const list = gags.filter((g) => g.when.includes(context));
  if (!list.length) return;
  const g = list[Math.floor(Math.random() * list.length)];
  gag = { g, start: now };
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
  el.hidden = false;
  requestAnimationFrame(() => el.classList.add("on"));
  $("host").classList.add("under");
}
function playGag(now) {
  const { g, start } = gag;
  const t = (now - start) / 1000;
  if (t >= (g.seconds || 5)) {
    gag = null;
    hideGag(true);
    return;
  }
  if (g.frames.length > 1) {
    const i = Math.floor(t * (g.fps || 8)) % g.frames.length;
    setSrc($("gag"), g.loop === false ? g.frames[Math.min(g.frames.length - 1, Math.floor(t * (g.fps || 8)))] : g.frames[i]);
  }
}
function hideGag(fade) {
  const el = $("gag");
  $("host")?.classList.remove("under");
  if (!el) return;
  el.classList.remove("on");
  if (!fade) el.hidden = true;
  else setTimeout(() => !el.classList.contains("on") && (el.hidden = true), 450);
}
