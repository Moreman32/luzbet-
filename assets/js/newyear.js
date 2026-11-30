// Новогоднее оформление «Советский Новый год»: гирлянда, ёлочные игрушки, снег, открытка в лобби.
// Включается само с 1 декабря по 14 января. Чисто декоративное: pointer-events:none, игры и вёрстку не трогает.
// Принудительно: ?ny=1 / ?ny=0 в адресе (запоминается). Снег отключается кнопкой ❄ в шапке.
import { h } from "./ui.js?v=2.4.0";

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
  const g = h("div", { class: "ny-garland", "aria-hidden": "true" });
  const n = innerWidth < 700 ? 14 : 30;
  const svg = `<svg viewBox="0 0 1000 30" preserveAspectRatio="none"><path d="${wirePath(n)}" fill="none" stroke="#2c3b2a" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
  g.innerHTML = svg;
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / n, y = sag(x * n % 1);
    const b = document.createElement("span");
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
    const dpr = Math.min(2, devicePixelRatio || 1);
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
