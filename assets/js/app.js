import { monitor, screenReady } from "./perf.js?v=2.9.1";
import { mountExtraEggs } from './eggs-extra.js?v=2.9.6';
import { sb, rpc, login, logout, ApiError } from "./api.js?v=2.9.1";
import { h, clear, icon, fmt, toast, modal, actionButton, store } from "./ui.js?v=2.9.8";
import { meme, lines } from "./memes.js?v=2.9.1";
import { supportButton } from "./support.js?v=2.9.1";
import { avatarWithFrame } from "./cosmetics.js?v=2.9.1";
import { initAchievements, checkNow } from "./achievements.js?v=2.9.11";
import { installEggs, stopEggScan } from "./eggs.js?v=2.9.1";
import { missingRoute } from "./egg-logic.mjs?v=2.9.1";
import { installLive, stopLive } from "./live.js?v=2.9.1";
import { decorateShell, nyActive, NY_TICKER, nyLoading, placeMandarin, showOrderOnce, syncMandarins } from "./newyear.js?v=2.9.1";
import { sfx } from "./sound.js?v=2.9.1";
if (location.protocol === "http:" && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) location.replace("https://" + location.host + location.pathname + location.search + location.hash);

const VIEWS = {
  radar: () => import("./views/polar.js?v=2.9.20").then(m=>m.table("radar")),
  polar: () => import("./views/polar.js?v=2.9.20").then(m=>m.table("polar")),
  keno: () => import("./views/studio.js?v=2.9.16").then(m=>m.table("keno")),
  coins: () => import("./views/studio.js?v=2.9.16").then(m=>m.table("coins")),
  host: () => import("./views/host.js?v=2.9.1"),
  lobby: () => import("./views/lobby.js?v=2.9.16"),
  roulette: () => import("./views/roulette.js?v=2.9.16"),
  blackjack: () => import("./views/blackjack.js?v=2.9.16"),
  crash: () => import("./views/crash.js?v=2.9.16"),
  dice: () => import("./views/dice.js?v=2.9.16"),
  mines: () => import("./views/mines.js?v=2.9.16"),
  higher_lower: () => import("./views/higher-lower.js?v=2.9.16"),
  plinko: () => import("./views/plinko.js?v=2.9.16"),
  horse: () => import("./views/horse.js?v=2.9.16"),
  rating: () => import("./views/rating.js?v=2.9.11"),
  line: () => import("./views/line.js?v=2.9.1"),
  office: () => import("./views/office.js?v=2.9.16"),
  history: () => import("./views/history.js?v=2.9.16"),
  fairness: () => import("./views/fairness.js?v=2.9.16"),
  profile: () => import("./views/profile.js?v=2.9.20"),
  shop: () => import("./views/shop.js?v=2.9.1"),
  eggs: () => import("./views/eggs.js?v=2.9.20"),
  admin: () => import("./views/admin.js?v=2.9.1"),
};
const exchange = true;
let marketPreloaded = false;
if(exchange) VIEWS.exchange = () => {
  if (!marketPreloaded) {
    marketPreloaded = true;
    for (const file of ["app.mjs?v=2.9.16","model.mjs","engine.mjs?v=2.9.16","casino.mjs","release/policy.mjs","panel.css?v=2.9.16"]) {
      const link = document.createElement("link");
      link.href = "/exchange/" + file;
      if (file.includes(".css")) { link.rel = "preload"; link.as = "style"; }
      else link.rel = "modulepreload";
      document.head.append(link);
    }
  }
  return import("./views/exchange.js?v=2.9.16");
};
if (!document.hidden && location.hash === "#/exchange") void VIEWS.exchange().catch(() => {});
const ALIAS = { showroom: "office", games: "lobby", hilo: "higher_lower", slots: "lobby", businka: "lobby", businka_slots: "lobby" };
const GAME_ROUTES = new Set(["roulette", "blackjack", "crash", "dice", "mines", "higher_lower", "plinko", "horse", "keno", "coins", "radar", "polar"]);
const NAV = [["lobby", "Игры"], ["rating", "Рейтинг"], ["shop", "🛒 Магазин"], ["eggs", "🥚 Пасхалки"], ["office", "Контора"]];
// Всегда в «Ещё ▾».
const NAV_MORE = [["history", "История"], ["fairness", "Честность"]];
// Эти пункты никогда не уходят в «Ещё», даже на узком экране.
// Only load the game module on intent. No mount, balance or bet RPC here.
let intent, styles;
function gameStyles() {
  if (!styles) styles = new Promise((resolve,reject) => {
    const link = document.createElement("link");
    link.rel="stylesheet";
    link.href="assets/css/games.css?v=2.9.19";
    link.onload=()=>resolve();
    link.onerror=()=>{ styles=null; link.remove(); reject(Error("Не загрузились стили игры")); };
    document.head.append(link);
  });
  return styles;
}
const warmTabs = new Set(["lobby", "rating", "shop", "office", "history", "fairness", "profile", "eggs"]);
function warmView(key) {
  if (document.hidden) return;
  const game = GAME_ROUTES.has(key);
  if (!game && !warmTabs.has(key)) return;
  // Only load code and styles. route() owns mount and all user actions.
  void Promise.all([
    VIEWS[key](),
    game ? gameStyles() : null,
    game ? import("./views/game-kit.js?v=2.9.16") : null,
  ]).catch(() => {});
}
function warmGame(event) {
  const link = event.target.closest?.("a[href^='#/']");
  if (!link || (event.type === "pointerover" && link.contains(event.relatedTarget))) return;
  const key = link.hash.slice(2).split(/[/?]/)[0];
  const net = navigator.connection;
  if (net?.saveData || /(^|-)2g$/.test(net?.effectiveType)) return;
  clearTimeout(intent);
  if (event.type === "pointerover") {
    const timer = intent = setTimeout(() => warmView(key), 110);
    link.addEventListener("pointerleave", () => clearTimeout(timer), {once:true});
  } else warmView(key);
}
for (const type of ["pointerover","touchstart","focusin"]) document.addEventListener(type,warmGame,{passive:true});
const NAV_KEEP = new Set(["eggs"]);

export const app = {
  retryRoute: () => route(),
  passwordChangeDialog,
  me: null,
  root: document.getElementById("app"),
  cleanup: null,
  balanceEl: null,

  setBalance(v) {
    if (!this.me || v === undefined || v === null) return;
    const changed = this.me.balance !== v;
    this.me.balance = v;
    if (this.balanceEl) {
      this.balanceEl.querySelector(".v").textContent = fmt(v);
      if (changed) { this.balanceEl.classList.remove("bump"); void this.balanceEl.offsetWidth; this.balanceEl.classList.add("bump"); }
    }
  },
  async refreshMe() {
    this.me = await rpc("rpc_me");
    this.setBalance(this.me.balance);
    notifyShopGifts(this.me);
    return this.me;
  },
  shopGifts(gifts) { if (this.me && gifts?.length) notifyShopGifts({ ...this.me, shopGifts: gifts }); },
  go(path) { if (location.hash !== "#/" + path) location.hash = "#/" + path; else this.route(); },
  route() { route(); },
};
window.addEventListener("lb:auth-lost", () => { app.me = null; renderLogin(); });

function notifyShopGifts(me) {
  if (!me.shopGifts?.length) return;
  const key = "shop-gifts:" + me.id;
  const seen = new Set(store.get(key, []));
  const fresh = me.shopGifts.filter((g) => !seen.has(g.tx_id));
  if (!fresh.length) return;
  const latest = fresh[0];
  toast(fresh.length > 1 ? `🎁 Новых подарков: ${fresh.length}. Они в магазине.`
    : `🎁 ${latest.sender}: подарок «${latest.title}». Он в магазине.`, "ok");
  store.set(key, [...new Set([...me.shopGifts.map((g) => g.tx_id), ...seen])].slice(0, 100));
}
function parseHash() {
  const raw = location.hash.replace(/^#\/?/, "") || "lobby";
  const [path, q = ""] = raw.split("?");
  const parts = path.split("/");
  return { view: parts[0] || "lobby", sub: parts[1] || null, params: new URLSearchParams(q) };
}

// Шапка: пункты, которые не помещаются по ширине, уходят в «Ещё ▾» (справа налево), а не обрезаются.
function moreMenu(pinned = []) {
  const list = h("div", { class: "nav-more-list", role: "menu" }, pinned);
  const btn = h("button", { class: "nav-more-btn", type: "button", "aria-haspopup": "true", "aria-expanded": "false",
    onclick: (e) => { e.stopPropagation(); const open = !wrap.classList.contains("open"); wrap.classList.toggle("open", open); btn.setAttribute("aria-expanded", String(open)); } }, "Ещё ▾");
  const wrap = h("div", { class: "nav-more", hidden: !pinned.length }, btn, list);
  return wrap;
}
function fitNav(nav) {
  if (!nav || !nav.isConnected) return;
  const more = nav.querySelector(".nav-more"), list = more.querySelector(".nav-more-list");
  // Вернуть перенесённое на место (закреплённые в «Ещё» не трогаем), затем переносить с конца, пока не влезет.
  // Активный пункт и пункты из NAV_KEEP не прячем.
  for (const a of [...list.children]) if (!a.dataset.pinned) nav.insertBefore(a, more);
  more.classList.remove("open");
  const pinned = list.querySelector("[data-pinned]");
  more.hidden = !list.children.length;
  if (getComputedStyle(nav).display !== "none") {
    const links = [...nav.querySelectorAll(":scope > a")];
    let i = links.length - 1;
    while (nav.scrollWidth > nav.clientWidth + 1 && i >= 0) {
      more.hidden = false;
      if (!links[i].classList.contains("active") && !links[i].dataset.keep) list.insertBefore(links[i], pinned);
      i--;
    }
  }
  more.classList.toggle("has-active", !!list.querySelector("a.active"));
}
let extraCleanup = null;
let fitTimer = 0;
window.addEventListener("resize", () => { clearTimeout(fitTimer); fitTimer = setTimeout(() => fitNav(document.querySelector(".hdr .nav")), 120); });
document.addEventListener("click", () => document.querySelector(".nav-more.open")?.classList.remove("open"));

const dismissedUpdates = new Set();
function gamesUpdate(player) {
  const key = "polar-launch-v2:" + player.id;
  if (dismissedUpdates.has(key) || store.get(key, false)) return null;
  const banner = h("aside", { class: "container games-update", "aria-label": "Новости казино" },
    h("div", { class: "games-update-sheet" },
      h("div", {},
        h("h2", {}, "Северная станция · награды"),
        h("p", {}, "В «Радаре» и «Полярной почте» появились 8 достижений, 10 пасхалок и 4 задания часа. Проверить секретный план можно бесплатно."),
        h("details", {}, h("summary", {style:{cursor:"pointer",marginTop:"8px"}}, "Что с «Бусинкой»?"),
          h("p", {}, "Стол закрыт. Чистый проигрыш вернули в ЛК, заработанные награды остались на счетах."))),
      h("div", { class: "games-update-links" },
        h("a", { href:"#/radar" }, "Радар ↗"),
        h("a", { href:"#/polar" }, "Полярная почта ↗"),
        h("a", { href:"#/eggs" }, "Подсказки ↗")),
      h("button", { class:"games-update-close", type:"button", "aria-label":"Закрыть новость об играх",
        onclick:()=>{ dismissedUpdates.add(key); store.set(key,true); banner.remove(); } }, "×")));
  return banner;
}

function shell(active) {
  const bal = h("div", { class: "balance-pill", title: "Баланс" }, h("span", { class: "v num" }, fmt(app.me.balance)), h("span", { class: "c" }, "ЛК"));
  app.balanceEl = bal;
  const cur = GAME_ROUTES.has(active) ? "lobby" : active;
  const link = ([k, label], extra = {}) => h("a", { href: "#/" + k, class: cur === k ? "active" : null, ...extra }, label);
  const nav = NAV.filter(([k]) => k !== "shop" || app.me.shopAllowed !== false)
    .map((item) => link(item, NAV_KEEP.has(item[0]) ? { "data-keep": "1" } : {}));
  if (exchange) nav.splice(1,0,h("a",{href:"#/exchange",class:cur==="exchange"?"active":null,"data-keep":"1"},"Биржа"));
  const pinnedMore = NAV_MORE.map((item) => link(item, { "data-pinned": "1" }));
  if (["admin", "owner"].includes(app.me.role)) pinnedMore.push(link(["admin", "Бэк-офис"], { "data-pinned": "1" }));
  const header = h("header", { class: "hdr" }, h("div", { class: "container" },
    h("a", { class: "logo", href: "#/lobby", "aria-label": "LuzBet" }, "ЛУЗ", h("b", {}, "БЕТ"), h("small", {}, "КОНТОРА")),
    h("nav", { class: "nav", "aria-label": "Главное меню" }, nav, moreMenu(pinnedMore)),
    h("div", { class: "spacer" }),
    bal,
    h("a", { class: "avatar-btn", href: "#/profile", title: "Профиль", "aria-label": "Профиль" }, avatarWithFrame(app.me, "btn"))));
  const tabs = [["lobby","Игры","grid"],["rating","Рейтинг","trophy"],["office","Контора","office"],["profile","Профиль","user"]].map(([k, label, ic]) =>
    h("a", { href: "#/" + k, class: cur === k ? "active" : null }, icon(ic), label));
  if (exchange) tabs.splice(1,0,h("a",{href:"#/exchange",class:cur==="exchange"?"active":null},icon("exchange"),"Биржа"));
  const main = h("main", { class: "page", id: "main" });
  const tick = [...(nyActive() ? NY_TICKER : []), ...lines("office.ticker")].sort(() => Math.random() - 0.5).slice(0, 12);   // cosmetic order only
  const ticker = h("div", { class: "ticker", "aria-hidden": "true" }, h("div", { class: "ticker-track" }, [...tick, ...tick].map((t) => h("span", {}, t))));
  const dot = h("button", { class: "footer-dot", title: "", onclick: async () => {
    const r = await rpc("rpc_egg_found", { p_egg: "footer_dot" });
    if (r?.fresh) toast(`🥚 Пасхалка «${r.title}» — ${r.found} из ${r.total} · +${fmt(r.reward)} ЛК`, "ok");
    if (r?.balance != null) app.setBalance(r.balance);
  }, style: { background: "transparent", border: 0, color: "inherit", padding: 0, cursor: "default", font: "inherit" } }, ".");
  const footer = h("footer", { class: "container muted", style: { textAlign: "center", fontSize: "11px", padding: "20px" } }, "Все операции протоколируются", dot);
  clear(app.root, header, ticker, gamesUpdate(app.me), main, footer, h("nav", { class: "tabbar", "aria-label": "Меню" }, tabs), supportButton(app));
  requestAnimationFrame(() => fitNav(header.querySelector(".nav")));
  try { decorateShell(header); } catch (e) { console.warn("ny", e); }
  return main;
}

let routeSeq = 0;
let seasonalReady = Promise.resolve();
async function route(initial = false) {
  extraCleanup?.(); extraCleanup = null;
  if (!app.me) return renderLogin();
  const { view: rawView, sub, params } = parseHash();
  const view = ALIAS[rawView] || rawView;
  const key = missingRoute(view,VIEWS) ? "missing" : view;
  if (key === "shop" && app.me.shopAllowed === false) return app.go("lobby");
  if (key === "admin" && !["admin", "owner"].includes(app.me.role)) return app.go("lobby");
  const start = performance.now();
  const seq = ++routeSeq;
  if (app.cleanup) { try { app.cleanup(); } catch { /* ignore */ } app.cleanup = null; }
  const main = shell(key === "missing" ? "lobby" : key);
  extraCleanup = mountExtraEggs(key, { toast, modal, setBalance: (b) => app.setBalance(b) });
  if (key === "missing") {
    const index = h("button", { class: "btn ghost", onclick: async () => {
      const { rpc } = await import("./api.js?v=2.9.1");
      const r = await rpc("rpc_egg_found", { p_egg: "not_found" });
      if (r?.fresh) toast(`🥚 Пасхалка «${r.title}» — ${r.found} из ${r.total} · +${fmt(r.reward)} ЛК`, "ok");
      if (r?.balance != null) app.setBalance(r.balance);
    } }, "индекса");
    clear(main, h("div", { class: "container card stack" },
      h("h1", {}, "404: строка не найдена, план запроса прилагается"),
      h("p", {}, "EXPLAIN: Seq Scan → Missing Relation → поиск ", index, " → 0 rows."),
      h("a", { href: "#/lobby" }, "Вернуться в реестр")));
    return;
  }
  main.appendChild(h("div", { class: "container muted" }, nyLoading() || "Загрузка…"));
  try {
    const moduleReady = VIEWS[key]();
    // Only the profile needs the collection count during mount.
    const [mod, kit] = await Promise.all([
      moduleReady,
      GAME_ROUTES.has(key) ? import("./views/game-kit.js?v=2.9.16") : null,
      key === "profile" ? seasonalReady : null,
      GAME_ROUTES.has(key) ? gameStyles() : null,
    ]);
    if (seq !== routeSeq) return;
    clear(main);
    const cleanup = await mod.mount(main, { app, sub, params, initial });
    if (seq !== routeSeq) { cleanup?.(); return; }
    app.cleanup = cleanup || null;
    extraCleanup?.attach(main);
    screenReady(key,start,!!kit);
    if (kit && !main.querySelector(".game-switch") && main.firstElementChild) {
      const { GAMES, howTo, switcher } = kit;
      const g = GAMES.find((x) => x.route === key), how = g ? howTo(g.slug) : null;
      main.firstElementChild.prepend(switcher(key));
      if (how) main.firstElementChild.querySelector(".game-head")?.after(how);
    }
    if (key === "profile" && sub === "exchange") main.querySelector(".ach-card")?.scrollIntoView({block:"start"});
    else window.scrollTo(0, 0);
    void seasonalReady.then(() => {
      if (seq === routeSeq && main.isConnected) placeMandarin(key, main, toast, app);
    }).catch(() => {});
  } catch (e) {
    console.error(e);
    clear(main, h("div", { class: "container" }, h("div", { class: "card" }, h("h3", {}, "Не удалось открыть раздел"),
      h("p", { class: "muted" }, e instanceof ApiError ? e.message : meme("error")))));
  }
}

function renderLogin() {
  ++routeSeq;
  monitor(null);
  stopLive();
  stopEggScan();
  extraCleanup?.(); extraCleanup = null;
  if (app.cleanup) { try { app.cleanup(); } catch { /* ignore */ } app.cleanup = null; }
  const u = h("input", { class: "input", id: "lg-user", autocomplete: "username", autocapitalize: "none", spellcheck: "false", required: true, maxlength: 24 });
  const p = h("input", { class: "input", id: "lg-pass", type: "password", autocomplete: "current-password", required: true, maxlength: 128 });
  const err = h("p", { class: "form-error", role: "alert" });
  const btn = h("button", { class: "btn primary lg block", type: "submit" }, "Войти");
  const form = h("form", { class: "stack", novalidate: true },
    h("div", { class: "field" }, h("label", { for: "lg-user" }, "Логин"), u),
    h("div", { class: "field" }, h("label", { for: "lg-pass" }, "Пароль"), p), err, btn);
  let busy = false;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy) return;
    err.textContent = "";
    if (!u.value.trim() || !p.value) { err.textContent = "Введите логин и пароль."; return; }
    busy = true; btn.disabled = true; btn.replaceChildren(h("span", { class: "spin" }));
    try {
      await login(u.value.trim().toLowerCase(), p.value);
      await boot(true);
    } catch (ex) {
      err.textContent = ex.message; sfx.error();
    } finally { busy = false; btn.disabled = false; btn.replaceChildren("Войти"); }
  });
  clear(app.root, h("div", { class: "auth-wrap" }, h("div", { class: "auth-card" },
    h("div", { class: "brand-big" }, "ЛУЗ", h("b", {}, "БЕТ")),
    h("div", { class: "card gilded stack" },
      h("h1", {}, "Вход"),
      h("p", { class: "muted" }, "Закрытый клуб. Виртуальные ЛК, настоящая математика."),
      form),
    h("p", { class: "muted", style: { textAlign: "center", marginTop: "18px", fontSize: "13px" } },
      "Аккаунты выдаёт администрация. Реальных денег здесь нет и не будет."))));
  u.focus();
}

export function passwordChangeDialog({ forced = false } = {}) {
  const p1 = h("input", { class: "input", type: "password", autocomplete: "new-password", maxlength: 72 });
  const p2 = h("input", { class: "input", type: "password", autocomplete: "new-password", maxlength: 72 });
  const err = h("p", { class: "form-error" });
  let m;
  const save = actionButton("Сохранить пароль", async () => {
    err.textContent = "";
    if (p1.value.length < 8 || p1.value.length > 72) { err.textContent = "Пароль: от 8 до 72 символов."; return; }
    if (p1.value !== p2.value) { err.textContent = "Пароли не совпадают."; return; }
    const { error } = await sb.auth.updateUser({ password: p1.value });
    if (error) { err.textContent = /reauth|nonce/i.test(error.message) ? "Нужно перезайти и повторить." : "Не удалось сменить пароль."; return; }
    await rpc("rpc_mark_password_changed");
    app.me.mustChangePassword = false;
    toast("Пароль обновлён.", "ok");
    m.close();
    if (forced && parseHash().view === "exchange") void route();
  }, { class: "btn primary block" });
  m = modal(h("div", { class: "stack" },
    h("h3", {}, forced ? "Смените временный пароль" : "Смена пароля"),
    forced ? h("p", { class: "muted" }, "Этот пароль вам выдали. Придумайте свой — так спокойнее всем, включая отдел безопасности.") : null,
    h("div", { class: "field" }, h("label", {}, "Новый пароль"), p1),
    h("div", { class: "field" }, h("label", {}, "Ещё раз"), p2), err, save));
  return m;
}

async function boot(fresh = false) {
  const loadStart = fresh ? performance.now() : 0;
  const { data } = await sb.auth.getSession();
  if (!data.session) { app.me = null; return renderLogin(); }
  try {
    // Overlap the requested view download with profile validation.
    warmView(parseHash().view);
    await app.refreshMe();
  } catch (e) {
    if (e instanceof ApiError && ["not_authenticated", "account_disabled", "no_profile"].includes(e.code)) {
      await logout("local"); app.me = null; renderLogin();
      if (e.code === "account_disabled") toast("Аккаунт отключён администрацией.", "error");
      return;
    }
    clear(app.root, h("div", { class: "auth-wrap" }, h("div", { class: "card stack" }, h("h3", {}, "Касса не отвечает"),
      h("p", { class: "muted" }, e.message), h("button", { class: "btn", onclick: () => boot() }, "Повторить"))));
    return;
  }
  monitor(args => sb.rpc("rpc_perf_batch",args),loadStart);
  seasonalReady = syncMandarins();
  void route(true);
  try { installEggs(toast, modal, (b) => app.setBalance(b)); } catch { /* пасхалки не мешают кассе */ }
  initAchievements(app, toast);
  try { installLive(app, toast); } catch { /* эфир — украшение */ }
  void checkNow();
  if (fresh) toast(meme("welcome"));
  if (app.me.mustChangePassword) passwordChangeDialog({ forced: true });
  else try { showOrderOnce(modal); } catch { /* праздник не должен ломать вход */ }
}

sb.auth.onAuthStateChange((event) => {
  if (event === "SIGNED_OUT") { app.me = null; renderLogin(); }
});
function startWhenVisible() {
  if (document.hidden) return;
  document.removeEventListener("visibilitychange", startWhenVisible);
  window.addEventListener("hashchange", () => route());
  void boot();
}
document.addEventListener("visibilitychange", startWhenVisible);
startWhenVisible();
