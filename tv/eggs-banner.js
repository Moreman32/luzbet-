// Плашка «нашёл пасхалку» (а также викторина и челлендж часа) на LuzBet TV: каждая находка из settings.egg_feed показывается один раз,
// по очереди, на 8 секунд. Ждёт, пока на экране заставка или срочная новость.
// Имя — только на офисном экране (как в Breaking News), на публичном — «Кто-то из игроков».
import { canAdvanceBanner } from "../assets/js/egg-logic.mjs?v=2.8.1";
import { shopAwardLine } from "../assets/js/shop-logic.mjs?v=2.8.1";
import { shopPerson } from "./shop.js?v=3";
const SHOW_MS = 8000, KEY = "tv-eggs-shown", MAX_BACKLOG = 5;
let queue = [], current = null, until = 0, office = false, timer = 0;

const shown = () => { try { return new Set(JSON.parse(localStorage.getItem(KEY) || "[]")); } catch { return new Set(); } };
const remember = (id) => {
  const s = [...shown(), id].slice(-200);
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* приватный режим */ }
};
const money = (n) => Math.round(Number(n) || 0).toLocaleString("ru-RU");

export function eggLine(e, isOffice) {
  if (e.kind === "gift" || e.kind === "shop") return shopAwardLine(e, isOffice);
  const who = isOffice && e.name ? String(e.name).slice(0, 40) : "Кто-то из игроков";
  const sum = "+" + money(e.reward) + " ЛК";
  if (e.egg_id === "archeologist") return { icon: "🏆", text: `${who} — Главный археолог конторы!`, sum };
  if (e.kind === "achievement") return { icon: "🏅", text: `${who} получил(а) «${e.title}»`, sum };
  if (e.kind === "quiz") return { icon: "🧠", text: `Викторина: ${who} — ${e.place || 1}-е место`, sum };
  if (e.kind === "challenge") return { icon: "🎯", text: `Челлендж часа: ${e.title}` + (e.min_bet > 1 ? ` (ставка от ${money(e.min_bet)} ЛК)` : ""), sum };
  if (e.kind === "challenge_win") return { icon: "🏆", text: `${who} выполнил челлендж «${e.title}»`, sum };
  return e.kind === "rare"
    ? { icon: "✨", text: `${who}: редкость «${e.title}»`, sum }
    : { icon: "🥚", text: `${who} нашёл пасхалку «${e.title}»`, sum };
}

let onChallenge = () => {};
export function configureEggs(isOffice, challenge = () => {}) {
  office = !!isOffice;
  onChallenge = challenge;
}

// Новые находки → в очередь (не больше 5 последних, если телевизор долго был выключен).
export function feedEggs(feed) {
  if (!Array.isArray(feed)) return;
  const seen = shown(), ids = new Set(queue.map((e) => e.id).concat(current ? [current.id] : []));
  const fresh = feed.filter((e) => e && e.id && !seen.has(e.id) && !ids.has(e.id));
  if (!fresh.length) return;
  const first = !localStorage.getItem(KEY);
  // Первый запуск телевизора: не вываливать всю историю, только последние.
  const take = first ? fresh.slice(-1) : fresh.slice(-MAX_BACKLOG);
  if (first) fresh.slice(0, -1).forEach((e) => remember(e.id));
  queue.push(...take);
  tick();
}

function busy() {
  const tc = document.getElementById("titlecard");
  return (tc && !tc.hidden) || document.body.classList.contains("breaking");
}
function el() {
  let b = document.getElementById("eggBanner");
  if (!b) {
    b = document.createElement("div");
    b.id = "eggBanner";
    b.setAttribute("aria-live", "polite");
    b.innerHTML = '<span class="eb-i"></span><span class="eb-t"></span><b class="eb-s"></b>';
    (document.getElementById("screen") || document.body).append(b);
  }
  return b;
}
function tick() {
  clearTimeout(timer);
  const now = Date.now();
  if (current && now < until) { timer = setTimeout(tick, until - now); return; }
  if (current) { el().classList.remove("on"); current = null; }
  if (!queue.length) return;
  if (!canAdvanceBanner(current, busy())) { timer = setTimeout(tick, 2000); return; }
  current = queue.shift();
  remember(current.id);
  const l = eggLine(current, office), b = el();
  b.className = ["rare", "quiz", "challenge", "challenge_win", "gift", "shop"].includes(current.kind) ? current.kind : "";
  b.querySelector(".eb-i").textContent = l.icon;
  const label = b.querySelector(".eb-t");
  label.textContent = l.text;
  const decoration = b.querySelector(".eb-player");
  decoration?.remove();
  if (office && current.author) {
    const person = shopPerson(current.author, { title: true });
    person.classList.add("eb-player");
    person.querySelector(".tv-shop-name").firstChild?.remove();
    label.before(person);
  }
  b.querySelector(".eb-s").textContent = l.sum;
  requestAnimationFrame(() => b.classList.add("on"));
  until = now + SHOW_MS;
  timer = setTimeout(tick, SHOW_MS + 700);
  if (current.kind === "challenge") onChallenge();
}
