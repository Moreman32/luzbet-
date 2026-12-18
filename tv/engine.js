import { showInventory } from './inventory.js?v=1';
import { loadShopAvatars, paintPortrait } from "./shop.js?v=3";
import { nextReplay, showReplay, clearReplay, officeEnabled, replayAccess } from "./replay.js?v=4";
import { showDashboard, hideDashboard, dashboardRefresh, nextDashboardScreen, setEggBoard } from "./dashboard.js?v=12";
import { startBroadcast } from "./broadcast-client.js?v=8";
import { configureShow, renderShow, stopShow, dashboardIntro, tickerFor, setLive, reactToChallenge, syncShopGag } from "./show.js?v=23";
import { configureEggs, feedEggs } from "./eggs-banner.js?v=8";
import { paintAiJoke } from "./ai-joke.js?v=3";
import { officeRequested } from "./office-auth.js?v=6";
import { setDashboardBroadcastPosition } from "./dashboard.js?v=12";
import { ensureOfficeConnection, deviceToken } from "./office-auth.js?v=6";
let lastKind = "",
  broadcastController = null,
  broadcastReplay = null;
const PROGRAMS = {
  news: ["desk", "news", "news", "НОВОСТИ"],
  times: ["newspaper", "newspaper", "times", "ОБЗОР ПРЕССЫ"],
  finance: ["calculator", "finance", "finance", "ЭКОНОМИКА"],
  science: ["scientist", "laboratory", "science", "НАУКА"],
  weather: ["weather", "weather", "weather", "ПРОГНОЗ"],
  investigation: ["detective", "investigation", "investigation", "РАССЛЕДОВАНИЕ"],
  court: ["lawyer", "director", "court", "СУД"],
  shopping: ["commercial", "news", "shopping", "РЕКЛАМА"],
  awards: ["awards", "awards", "awards", "НАГРАДЫ"],
  sport: ["sports", "sports", "sport", "ОБЗОР"],
  evening: ["tired", "evening", "evening", "ИТОГИ"],
  breaking: ["emergency", "breaking", "breaking-news", "СРОЧНО"],
};
const $ = (id) => document.getElementById(id);
const labPreview = new URLSearchParams(location.search).get("lab") === "1" && new URLSearchParams(location.search).get("preview") === "1";
const preview = new URLSearchParams(location.search).get("preview") === "1";
document.body.classList.toggle("preview", preview);
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const clock = new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Nicosia", hour: "2-digit", minute: "2-digit" });
const safeText = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");
export function normalizeFeed(raw) {
  if (raw?.version !== 1 || !Array.isArray(raw.stories)) return [];
  return raw.stories.slice(0, 500).flatMap((s) => {
    if (!s || !Object.hasOwn(PROGRAMS, s.program)) return [];
    const id = safeText(s.id, 100),
      headline = safeText(s.headline, 100),
      body = safeText(s.body, 2400);
    return id && headline && body
      ? [
          {
            id,
            program: s.program,
            headline,
            body,
            thought: safeText(s.thought, 65),
            ticker: safeText(s.ticker, 160) || headline,
            kind: "satire",
          },
        ]
      : [];
  });
}
let stories = [],
  poses = {},
  index = 0,
  paused = false,
  mode = "ambient",
  remaining = 480,
  active = null,
  pages = [],
  page = 0,
  elapsed = 0,
  frame = 0,
  blinkAt = 0,
  transition = 0;
const loaded = new Map();
const accents = {
  news: "#dbb66b",
  times: "#e7c995",
  finance: "#85d7be",
  science: "#91c9ff",
  weather: "#9bdcff",
  investigation: "#d2b0f9",
  court: "#e0c59b",
  shopping: "#ffb6ce",
  awards: "#ffe09a",
  sport: "#a6d792",
  evening: "#c3b8ef",
  breaking: "#ff7979",
};
function restartAnimation(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}
function ticker(message) {
  const line =
    [
      message,
      ...stories
        .filter((s) => s.id !== active?.id)
        .slice(0, 3)
        .map((s) => s.ticker),
    ]
      .filter(Boolean)
      .join("    •    ") + "    •    ";
  writeTicker(line, true);
  const el = $("ticker");
  $("screen").style.setProperty("--ticker-duration", Math.max(30, (el.scrollWidth / Math.max(1, $("screen").clientWidth)) * 42) + "s");
}

// Обе копии текста лежат в одной дорожке и едут вместе — разъехаться и наложиться не могут.
let exchangeLine = "";
if (!preview) {
  const refreshQuotes=async()=>{
    if (broadcastController?.diagnostics?.()?.failures > 0) { exchangeLine = ''; return; }
    try{
      const response=await fetch("https://kdsowktuirtkxnmtyoaz.supabase.co/functions/v1/exchange/quotes",{headers:{Authorization:"Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imtkc293a3R1aXJ0a3hubXR5b2F6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODEwNzIyODcsImV4cCI6MjA5NjY0ODI4N30.iabbLp2sGXmMdE6SvlsoDCqukRy92jrj9x2gpHGxoZY"},signal:AbortSignal.timeout(4000)});
      const {quotes}=await response.json();
      exchangeLine=quotes.length?"   •   БИРЖА   "+quotes.join("   •   "):"";
    }catch{ exchangeLine=""; }
  };
  refreshQuotes();
  setInterval(refreshQuotes,60000);
}
function writeTicker(line, force) {
  line+=exchangeLine;
  const a = $("ticker"), b = $("tickerCopy"), track = $("tickerTrack");
  if (!a || (!force && a.textContent === line && b?.textContent === line)) return;
  a.textContent = line;
  if (b) b.textContent = line;
  if (track) {
    track.style.animation = "none";
    void track.offsetWidth;
    track.style.animation = "";
  }
}

function setTicker(line) {
  writeTicker(line, false);
}
const serverNow = () => broadcastController?.serverNow?.() ?? Date.now();
async function getJSON(path) {
  const r = await fetch(path, { cache: "no-cache", signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw Error(path);
  return r.json();
}
function preload(path) {
  if (!path) return Promise.resolve(false);
  if (!loaded.has(path)) {
    if (loaded.size > 36) loaded.delete(loaded.keys().next().value);
    const im = new Image();
    loaded.set(
      path,
      new Promise((resolve) => {
        let settled = false;
        const finish = (ok) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (!ok) loaded.delete(path);
          resolve(ok);
        };
        const timer = setTimeout(() => finish(false), 12000);
        im.onload = () => finish(true);
        im.onerror = () => finish(false);
        im.src = path;
      }),
    );
  }
  return loaded.get(path);
}
function setImage(el, path) {
  if (path && el.getAttribute("src") !== path) el.src = path;
}
function posePath(p, state) {
  const x = poses[p]?.[state] || poses[p]?.idle;
  return typeof x === "string" && /^assets\/host\/[a-z-]+\.webp$/.test(x) ? x : null;
}
function visual(s) {
  return labPreview && s.visual ? [s.visual.pose, s.visual.studio, s.visual.intro, PROGRAMS[s.program][3]] : PROGRAMS[s.program];
}
async function warm(s) {
  const [p, b, i] = visual(s);
  const resources = await Promise.all([
    preload("assets/studios/" + b + ".webp"),
    preload("assets/intros/" + i + ".webp"),
    ...["idle", "talk", "talkWide", "blink"].map((k) => preload(posePath(p, k))),
  ]);
  if (s.program !== "breaking") {
    for (const pose of ["analyst", "laughing"]) {
      for (const state of ["idle", "blink"]) void preload(posePath(pose, state));
    }
  }
  return resources[0] && resources[2];
}
function paginate(text) {
  const measure = $("measure");
  const maxHeight = parseFloat(getComputedStyle(measure).lineHeight) * 2.98;
  const words = text.split(/\s+/).flatMap((w) => (w.length > 45 ? w.match(/.{1,45}/gu) : [w]));
  const result = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? current + " " + word : word;
    measure.textContent = candidate;
    if (current && (measure.scrollHeight > maxHeight + 2 || candidate.length > 160)) {
      result.push(current);
      current = word;
    } else current = candidate;
  }
  if (current) result.push(current);
  return result.length ? result : [""];
}
function duration(t) {
  if (active?.program !== "breaking") return 900;
  if (labPreview && active?.duration_seconds) return Math.max(3, active.duration_seconds / Math.max(1, pages.length));
  return Math.max(12, Math.ceil(t.split(/\s+/).length / 2.5) + 5);
}
function showPage() {
  elapsed = 0;
  $("speech").textContent = pages[page];
  restartAnimation($("speech"), "enter");
  $("page").textContent = pages.length > 1 ? page + 1 + " / " + pages.length : "";
  $("bubble").hidden = true;
  if (active.program === "breaking" && active.thought && page === pages.length - 1) {
    $("bubble").textContent = active.thought;
  }
}
function ambient() {
  if (labPreview) {
    paused = true;
    $("pause").textContent = "Повторить";
    return;
  }
  clearReplay();
  transition++;
  mode = "ambient";
  remaining = 480;
  $("intro").hidden = true;
  $("caption").hidden = true;
  $("bubble").hidden = true;
  $("ambient").hidden = true;
  showDashboard();
  $("channel").textContent = "АНАЛИТИКА LUZBET";
  setImage($("studio"), "assets/studios/news.webp");
  setImage($("host"), posePath("desk", "idle"));
  $("screen").style.setProperty("--accent", accents.news);
  ticker(active?.ticker || "Редакция готовит следующий выпуск");
  if (stories.length) void warm(stories[index]);
}
async function startStory() {
  clearReplay();
  if (!stories.length) return;
  const token = ++transition;
  mode = "loading";
  active = stories[index];
  if (active.program !== "breaking" && (active.headline.length > 65 || active.body.length > 250)) {
    index = (index + 1) % stories.length;
    broadcastUnavailable("Длинный сценарий пропущен: нужны заголовок до 65 и законченная шутка до 250 символов.");
    return;
  }
  document.body.classList.toggle("news", active.program !== "breaking");
  if (active.program !== "breaking") document.body.classList.add("broadcast");
  index = (index + 1) % stories.length;
  const [p, b, i, label] = visual(active);
  await warm(active);
  if (token !== transition) return;
  $("host").hidden = false;
  $("studio").hidden = false;
  setImage($("studio"), "assets/studios/" + b + ".webp");
  setImage($("host"), posePath(p, "idle"));
  hideDashboard();
  $("ambient").hidden = true;
  $("caption").hidden = false;
  $("channel").textContent = label;
  $("kicker").textContent = "ДЕМОНСТРАЦИОННЫЙ ЭФИР • " + label;
  $("headline").textContent = active.headline;
  ticker(active.ticker);
  $("screen").style.setProperty("--accent", accents[active.program] || accents.news);
  pages = active.program !== "breaking" ? [active.body] : paginate(active.body);
  page = 0;
  showPage();
  if (active.program !== "breaking") {
    $("intro").hidden = true;
    mode = "story";
    elapsed = 0;
    void warm(stories[index]);
    return;
  }
  setImage($("intro"), "assets/intros/" + i + ".webp");
  $("intro").classList.remove("fade");
  $("intro").hidden = false;
  mode = "intro";
  setTimeout(
    () => {
      if (token !== transition) return;
      $("intro").classList.add("fade");
      setTimeout(
        () => {
          if (token !== transition) return;
          $("intro").hidden = true;
          mode = "story";
          elapsed = 0;
          if ($("sweep")) restartAnimation($("sweep"), "go");
        },
        reduced ? 0 : 500,
      );
    },
    reduced ? 500 : 2200,
  );
  void warm(stories[index]);
}
let replayTurn = true;
async function start() {
  if (mode === "loading") return;
  if (labPreview || !officeEnabled() || !replayTurn) {
    replayTurn = true;
    return startStory();
  }
  const token = ++transition;
  mode = "loading";
  const r = await nextReplay();
  if (token !== transition) return;
  if (paused) {
    ambient();
    return;
  }
  if (!r) return startStory();
  hideDashboard();
  $("intro").hidden = true;
  $("caption").hidden = true;
  $("bubble").hidden = true;
  $("ambient").hidden = true;
  $("studio").hidden = true;
  $("host").hidden = true;
  if (!showReplay(r)) return startStory();
  replayTurn = false;
  mode = "replay";
  remaining = 16;
  $("channel").textContent = "АРХИВ • РЕКОНСТРУКЦИЯ";
  ticker("Архив завершённых событий • виртуальные ЛК");
  restartAnimation($("sweep"), "go");
}
window.addEventListener("tv-office-auth-lost", () => {
  if (mode === "replay" || mode === "loading") ambient();
});
window.addEventListener("storage", (e) => {
  if (officeEnabled() && (e.key === "luzbet2-auth" || e.key === null) && !e.newValue) {
    ambient();
  }
});
function tick() {
  $("clock").textContent = clock.format(new Date());
  if (broadcastController) {
    broadcastController.tick();
    return;
  }
  if (paused) return;
  if (mode === "replay") {
    if (--remaining <= 0) ambient();
    return;
  }
  if (mode === "ambient") {
    if (--remaining <= 0) void start();
    return;
  }
  if (mode !== "story") return;
  elapsed++;
  const seconds = duration(pages[page]);
  if (active.program === "breaking" && active.thought && page === pages.length - 1 && elapsed >= seconds && $("bubble").hidden) {
    $("bubble").hidden = false;
    restartAnimation($("bubble"), "pop");
  }
  if (elapsed >= seconds + (active.program === "breaking" && active.thought && page === pages.length - 1 ? 8 : 0)) {
    if (page + 1 < pages.length) {
      page++;
      showPage();
    } else ambient();
  }
}
function animate() {
  if (document.hidden) return;
  if (broadcastController) {
    if (mode !== "story") return; // mode "show": ведущим управляет show.js
    const a = broadcastController.animation();
    const base = visual(active)[0],
      p = active.program !== "breaking" && !a.intro ? [base, "analyst", "laughing"][Math.floor(Date.now() / 60000) % 3] : base;
    const path = posePath(p, a.state);
    setImage($("host"), loaded.has(path) ? path : posePath(p, "idle"));
    $("host").style.transform = a.pose === "aside" ? "translateX(.15%)" : a.pose === "reaction" ? "translateY(-.12%)" : "";
    return;
  }
  if (mode === "replay") return;
  if (reduced || mode === "intro" || mode === "loading") return;
  if (paused) {
    if (mode === "story") setImage($("host"), posePath(visual(active)[0], "idle"));
    return;
  }
  if (mode === "ambient") {
    $("host").hidden = true;
    $("studio").hidden = true;
    return;
  }
  $("host").hidden = false;
  $("studio").hidden = false;
  const base = mode === "story" ? visual(active)[0] : "desk",
    p = active?.program !== "breaking" ? [base, "analyst", "laughing"][Math.floor(Date.now() / 60000) % 3] : base;
  const now = Date.now();
  let state = "idle";
  if (now > blinkAt) {
    state = "blink";
    blinkAt = now + 3500 + Math.random() * 5000;
  } else if (mode === "story" && elapsed < duration(pages[page]) - 3) {
    state = ["idle", "talk", "talkWide", "talk", "idle", "talk", "talk", "idle"][Math.floor(Math.random() * 8)];
  }
  const path = posePath(p, state);
  if (path && loaded.has(path)) setImage($("host"), path);
}
$("analyticsNext").onclick = () => {
  if (mode !== "ambient") ambient();
  nextDashboardScreen();
};
$("dash").onclick = () => {
  ambient();
  void dashboardRefresh();
};
$("next").onclick = () => void start();
$("pause").onclick = () => {
  if (labPreview && paused) {
    paused = false;
    void startStory();
    return;
  }
  paused = !paused;
  document.body.classList.toggle("paused", paused);
  $("pause").textContent = paused ? "Продолжить" : "Пауза";
};
$("full").onclick = () => {
  document.documentElement.requestFullscreen?.().catch(() => {});
};
window.addEventListener("resize", () => {
  if (broadcastController || active?.program !== "breaking") return;
  if (mode === "story") {
    const previous = pages.slice(0, page).join(" ").length;
    pages = active.program !== "breaking" ? [active.body] : paginate(active.body);
    let n = 0;
    page = 0;
    while (page + 1 < pages.length && n + pages[page].length < previous) {
      n += pages[page].length + 1;
      page++;
    }
    showPage();
  }
});
// Виджет «как дела у ведущего» в шапке: баланс и неделя аккаунта ведущего (settings.host с сервера).
function hostWidget(h) {
  let el = $("hostWidget");
  if (!h || typeof h.balance !== "number") { el?.remove(); return; }
  if (!el) {
    el = document.createElement("span");
    el.id = "hostWidget";
    document.querySelector("header").append(el);
  }
  const fmt = (n) => Math.round(Math.abs(n)).toLocaleString("ru-RU");
  const w = Number(h.week) || 0;
  el.replaceChildren();
  const add = (cls, text) => { const x = document.createElement(cls === "i" ? "i" : "b"); if (cls !== "i") x.className = cls; x.textContent = text; el.append(x); };
  add("i", "Ведущий:");
  add("", fmt(h.balance) + " ЛК");
  add("i", "неделя");
  add(w > 0 ? "up" : w < 0 ? "down" : "", (w > 0 ? "+" : w < 0 ? "−" : "") + fmt(w));
}
async function renderBroadcast(f, data) {
  const token = ++transition;
  hostWidget(data?.settings?.host);
  setLive(data?.settings);
  setEggBoard(data?.settings?.egg_board);
  if (f.kind !== "dashboard") { paintPortrait(null); syncShopGag(null); }
  $("screen").dataset.materialId = f.id;
  if ((f.kind === "news" || f.kind === "breaking") && f.show) {
    clearReplay();
    hideDashboard();
    $("ambient").hidden = true;
    $("intro").hidden = true;
    $("bubble").hidden = true;
    document.body.classList.add("broadcast");
    document.body.classList.remove("special");
    mode = "show";
    const ok = await renderShow(f);
    if (token !== transition) return false;
    if (!ok) {
      broadcastUnavailable("Не удалось загрузить студию");
      return false;
    }
    setTicker(tickerFor(f, data.settings, serverNow()));
    lastKind = f.kind;
    return true;
  }
  stopShow();
  lastKind = f.kind;
  clearReplay();
  $("intro").hidden = true;
  $("bubble").hidden = true;
  $("ambient").hidden = true;
  document.body.classList.add("broadcast");
  document.body.classList.toggle("breaking", f.kind === "breaking");
  document.body.classList.toggle("special", f.kind === "special");
  document.body.classList.toggle("news", f.kind === "news");
  $("screen").style.setProperty("--ticker-duration", (data.settings.ticker_seconds || 45) + "s");
  if (f.kind === "replay") {
    const r = await nextReplay(f.id);
    if (token !== transition) return false;
    if (!r) {
      broadcastUnavailable("Нет разрешённых повторов. Статистика продолжается.");
      return false;
    }
    hideDashboard();
    $("caption").hidden = true;
    $("host").hidden = true;
    $("studio").hidden = true;
    broadcastReplay = { frame: f.id, id: r.id };
    mode = "replay";
    return showReplay(r);
  }
  if (f.kind === "dashboard") {
    mode = "ambient";
    $("caption").hidden = true;
    $("studio").hidden = true;
    $("host").hidden = true;
    document.body.classList.remove("news", "breaking", "special");
    document.querySelector("footer b").textContent = "LUZBET • ЦИФРЫ";
    $("channel").textContent = "СТАТИСТИКА LUZBET";
    showDashboard();
    setTicker(tickerFor(null, data.settings, serverNow()));
    if (lastKind !== "dashboard") dashboardIntro(f);
    lastKind = "dashboard";
    return true;
  }
  active = { ...f.script, id: f.id, program: Object.hasOwn(PROGRAMS, f.script.program) ? f.script.program : "news" };
  const resources = await warm(active);
  if (token !== transition) return false;
  if (!resources) {
    broadcastUnavailable("Не удалось загрузить студию. Статистика продолжается.");
    return false;
  }
  const [p, b, i, label] = visual(active);
  hideDashboard();
  mode = "story";
  $("host").hidden = false;
  $("studio").hidden = false;
  setImage($("studio"), "assets/studios/" + b + ".webp");
  setImage($("host"), posePath(p, "idle"));
  $("caption").hidden = false;
  document.querySelector("footer b").textContent = active.fiction === false ? "LUZBET • ФАКТЫ" : "LUZBET • САТИРА";
  $("headline").textContent = active.headline;
  $("speech").textContent = active.body;
  $("page").textContent = "";

  $("channel").textContent = label;
  $("kicker").textContent =
    (f.kind === "breaking" ? "СРОЧНО · " : active.fiction === false ? "ФАКТЫ · " : "САТИРИЧЕСКАЯ ВСЕЛЕННАЯ · ") + label;
  ticker(active.ticker || active.headline);
  $("screen").style.setProperty("--accent", accents[active.program]);
  if (
    $("caption").scrollHeight > $("caption").clientHeight ||
    $("speech").getBoundingClientRect().bottom > $("caption").getBoundingClientRect().bottom - 12
  ) {
    broadcastUnavailable("Материал не помещается на экране. Нужна редакторская правка.");
    return false;
  }
  // Full text is present immediately; intro never covers the reading panel.
  if (!f.resumed && Date.now() < Date.parse(f.intro_until)) {
    restartAnimation($("sweep"), "go");
  }
  return true;
}
function broadcastUnavailable(message) {
  paintPortrait(null);
  syncShopGag(null);
  transition++;
  stopShow();
  if (message) console.info("TV:", message);
  message = "СТАТИСТИКА LUZBET";
  document.body.classList.remove("news", "breaking", "special");
  mode = "ambient";
  clearReplay();
  $("intro").hidden = true;
  $("caption").hidden = true;
  $("bubble").hidden = true;
  $("host").hidden = true;
  $("studio").hidden = true;
  $("ambient").hidden = true;
  showDashboard();
  $("channel").textContent = message;
}
async function bootstrap() {
  try {
    if (!preview || new URLSearchParams(location.search).get("broadcast") === "1") {
      [poses] = await Promise.all([getJSON("./host.json"), loadShopAvatars()]);
      configureShow(poses, serverNow, officeRequested);
      configureEggs(officeRequested, reactToChallenge);
      document.body.classList.add("broadcast");
      const dryRun = preview && new URLSearchParams(location.search).get("broadcast") === "1";
      if (!dryRun) await ensureOfficeConnection();
      broadcastController = startBroadcast({
        render: renderBroadcast,
        dashboard: setDashboardBroadcastPosition,
        unavailable: broadcastUnavailable,
        validate: async (st) => {
          try { feedEggs(st?.settings?.egg_feed); } catch { /* плашка — украшение */ }
          showInventory(st?.settings?.egg_inventory, officeRequested, serverNow());
          setLive(st?.settings);
          setEggBoard(st?.settings?.egg_board);
          const dashboard = st?.current?.kind === "dashboard" && st.control !== "paused";
          const enabled = officeRequested && !!deviceToken();
          const now = serverNow();
          if (st?.current) {
            setTicker(tickerFor(st.current, st.settings, now));
            const width = Math.max(1, $("screen").clientWidth);
            $("screen").style.setProperty("--ticker-duration", (st.settings?.ticker_custom?.length
              ? Math.max(45, $("ticker").scrollWidth / width * 27)
              : st.settings?.ticker_seconds || 45) + "s");
          }
          paintPortrait(enabled && dashboard ? st.settings?.shop_portrait : null, now);
          syncShopGag(enabled && dashboard ? st.settings?.shop_gags : null, now);
          paintAiJoke(enabled && st.control !== "paused" ? st.settings?.shop_ai_joke : null, now);
          if (mode === "replay" && broadcastReplay && !(await replayAccess(broadcastReplay.frame, broadcastReplay.id)))
            broadcastUnavailable("Повтор недоступен. Статистика продолжается.");
        },
        diagnostic: (d) => {
          $("live").textContent = dryRun ? "DRY RUN · $0" : d.connected ? "● ЭФИР" : "● НЕТ СВЯЗИ";
        },
        dryRun,
      });
      if (dryRun) {
        $("next").textContent = "Тест Breaking";
        $("next").onclick = () => broadcastController.breakTest();
        $("pause").textContent = "Ускорение ×60";
        $("pause").onclick = () => broadcastController.speedTest(60);
      }

      return;
    }
    if (labPreview) {
      $("live").textContent = "AI LAB · ПРЕДПРОСМОТР";
      $("dash").hidden = true;
      $("analyticsNext").hidden = true;
      [poses, stories] = await Promise.all([getJSON("./host.json"), import("./ai-preview.js?v=1").then((m) => m.loadLabPreview())]);
      await startStory();
      setTimeout(() => location.reload(), 15 * 60 * 1000);
      return;
    }
    [poses, stories] = await Promise.all([getJSON("./host.json"), getJSON("./demo-feed.json").then(normalizeFeed)]);
    if (!stories.length) throw Error("empty feed");
    await warm(stories[0]);
    void Promise.all(["idle", "blink"].map((k) => preload(posePath("desk", k))));
    ambient();
  } catch (e) {
    if (labPreview) {
      paused = true;
      hideDashboard();
      $("caption").hidden = true;
      $("ambient").hidden = false;
      $("ambientText").textContent = e.message;
      return;
    }
    console.error("TV startup", e);
    $("caption").hidden = true;
    $("ambient").hidden = false;
    $("ambientText").textContent = "Подключаемся к студии. Ведущий поправляет галстук.";
    showDashboard();
    setTimeout(() => void bootstrap(), 30000);
  }
}
for (const id of ["host", "studio"])
  $(id).addEventListener?.("error", () => {
    if (broadcastController) broadcastController.invalidate("Ошибка изображения. Статистика продолжается.");
  });
void bootstrap();
setInterval(tick, 1000);
setInterval(animate, 240);
tick();

// Автообновление: раз в 5 минут сверяем tv/version.json. Новая версия → перезагрузка,
// но только в паузе между выпусками (на дашборде), чтобы не обрывать шутку.
(() => {
  if (new URLSearchParams(location.search).has("preview")) return;
  let loaded = null;
  const check = async () => {
    try {
      const v = (await (await fetch("./version.json?ts=" + Date.now(), { cache: "no-store" })).json()).v;
      if (!loaded) { loaded = v; return; }
      if (v && v !== loaded && !document.body.classList.contains("show") && !document.body.classList.contains("breaking")) location.reload();
    } catch { /* сеть моргнула — проверим позже */ }
  };
  void check();
  setInterval(check, 5 * 60 * 1000);
})();
