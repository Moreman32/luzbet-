// Супер редкие события: примерно 1 раунд из 500. Решает сервер (флаг round.rare: sha256(id раунда) % 500 = 0)
// и сам начисляет премию за первую редкость каждого вида. Здесь только анимация после того, как раунд засчитан.
// Проверка анимации: ?rare=1 в адресе включает события на каждом раунде (без премии; ?rare=0 — выключает).
import { h, reducedMotion } from "./ui.js?v=2.6.1";
import { sfx } from "./sound.js?v=2.6.1";
import { looseObject } from "./views/shared.js?v=2.6.1";
import { recordRare } from "./eggs.js?v=2.6.1";

const TEST_KEY = "lb-rare-test";
(() => {
  const m = location.search.match(/[?&]rare=([01])/) || location.hash.match(/[?&]rare=([01])/);
  if (m) try { m[1] === "1" ? localStorage.setItem(TEST_KEY, "1") : localStorage.removeItem(TEST_KEY); } catch { /* приватный режим */ }
})();
const testMode = () => { try { return localStorage.getItem(TEST_KEY) === "1"; } catch { return false; } };

const $ = (sel) => document.querySelector(sel);
const rect = (el) => el?.getBoundingClientRect() || { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 };
const later = (el, ms) => setTimeout(() => el.remove(), ms);
function layer(cls, ms) { const el = h("div", { class: "rare-fx " + cls, "aria-hidden": "true" }); document.body.appendChild(el); later(el, ms); return el; }
function over(target, cls, children, ms) {
  const r = rect(target);
  const el = h("div", { class: "rare-over " + cls, "aria-hidden": "true" }, children);
  el.style.left = r.left + scrollX + "px"; el.style.top = r.top + scrollY + "px";
  el.style.width = r.width + "px"; el.style.height = r.height + "px";
  document.body.appendChild(el); later(el, ms); return el;
}

const EVENTS = {
  roulette: {
    id: "roulette", title: "Шарик пробил экран",
    text: "Счёт за стекло — 0 ЛК, касса угощает. Результат спина засчитан по сиду, осколки — по акту.",
    run() {
      const svgNS = "http://www.w3.org/2000/svg", s = document.createElementNS(svgNS, "svg");
      const cx = innerWidth * (0.3 + Math.random() * 0.4), cy = innerHeight * (0.3 + Math.random() * 0.3);
      s.setAttribute("viewBox", `0 0 ${innerWidth} ${innerHeight}`); s.setAttribute("class", "rare-crack");
      let d = "";
      for (let i = 0; i < 11; i++) {
        let x = cx, y = cy, a = (i / 11) * Math.PI * 2 + Math.random() * 0.4;
        d += `M${x} ${y}`;
        for (let k = 0; k < 6; k++) { a += (Math.random() - 0.5) * 0.7; const l = 40 + Math.random() * 90; x += Math.cos(a) * l; y += Math.sin(a) * l; d += ` L${x.toFixed(0)} ${y.toFixed(0)}`; }
      }
      const p = document.createElementNS(svgNS, "path"); p.setAttribute("d", d); s.appendChild(p);
      const wrap = layer("rare-crack-wrap", 6000); wrap.appendChild(s);
      try { sfx.crack(); } catch { /* звук */ }
      const ball = document.createElement("div"); ball.className = "rare-ball-hit"; ball.style.left = cx - 17 + "px"; ball.style.top = cy - 17 + "px"; wrap.appendChild(ball);
    },
  },
  crash: {
    id: "crash", title: "Ракета вышла на орбиту",
    text: "Связь с ЦУПом устойчивая. Над конторой пролетает спутник LuzBet‑1, выплата — строго по сиду.",
    run() {
      const r = rect($(".gk-stage"));
      const rocket = layer("rare-rocket", 3000); rocket.textContent = "🚀";
      rocket.style.left = r.left + r.width / 2 - 40 + "px"; rocket.style.top = r.top + r.height / 2 - 40 + "px";
      setTimeout(() => { const sat = layer("rare-sat", 7000); sat.textContent = "🛰️"; }, 1600);
    },
  },
  bj: {
    id: "bj", title: "Дилер ушёл на перекур",
    text: "Стол временно без присмотра. Карты никто не трогал — они под наблюдением сида.",
    run() { over($(".bj-table"), "rare-smoke", [h("div", { class: "rare-note" }, h("b", {}, "Ушёл на перекур."), h("span", {}, "Скоро буду. Карты не трогать. — Дилер"))], 5500); },
  },
  dice: {
    id: "dice", title: "Кубик встал на ребро",
    text: "Комиссия совещается… Решили засчитать то, что сказал сид. Кубик отправлен в музей конторы.",
    run() { over($(".dice-stage"), "rare-edge", [h("div", { class: "rare-edge-die" }, "🎲"), h("div", { class: "rare-edge-cap" }, "НА РЕБРЕ")], 5000); },
  },
  mines: {
    id: "mines", title: "Сапёр вынес бомбу",
    text: "Плановая проверка поля. Сапёр извинился, поле восстановлено в исходном виде по сиду.",
    run() { const el = over($(".gk-stage"), "rare-walk", [h("div", { class: "rare-walker" }, "👷💣")], 6000); el.classList.add("go"); },
  },
  slots: {
    id: "slots", title: "Автомат выдал чек",
    text: "Автомат перепутал себя с кассой и распечатал чек. Налоговая уже в курсе. Наверное.",
    run() {
      const no = 100000 + Math.floor(Math.random() * 900000);
      over($(".sl-stage"), "rare-receipt-wrap", [h("div", { class: "rare-receipt" },
        h("b", {}, "ООО «ЛУЗБЕТ»"), h("span", {}, "ЧЕК № " + no),
        h("span", {}, "Мандарин ............ 1 шт"), h("span", {}, "Надежда ............. 1 шт"),
        h("span", {}, "Удача ......... по сиду"), h("b", {}, "ИТОГО: БЕСЦЕННО"), h("small", {}, "Спасибо за покупку!"))], 6500);
    },
  },
  plinko: {
    id: "plinko", title: "Шариковый дождь",
    text: "У доски порвался мешок с шариками. Все шарики декоративные, ставка была одна.",
    run() { const st = $(".gk-stage"); for (let i = 0; i < 24; i++) setTimeout(() => looseObject(st, { className: "pl-loose-ball", size: 22 + Math.random() * 14, duration: 3200, trail: false }), i * 60); },
  },
  hl: {
    id: "hl", title: "Колода взорвалась",
    text: "Колода не выдержала напряжения. Новая колода уже перемешана — честно, по сиду.",
    run() { const st = $(".hl-table"), suits = ["🂡", "🃁", "🂱", "🃑", "♠️", "♥️", "♦️", "♣️"]; for (let i = 0; i < 14; i++) setTimeout(() => looseObject(st, { content: suits[i % suits.length], className: "lb-emoji", size: 46, duration: 3500, trail: false }), i * 70); },
  },
  horse: {
    id: "horse", title: "Лошадь перепутала направление",
    text: "Пятая лошадь уверенно пришла первой. К старту. Результат забега засчитан по сиду.",
    run() { const el = layer("rare-horse", 6500); el.textContent = "🐎"; },
  },
};

export function maybeRare(game, net, rare = false) {
  const ev = EVENTS[game];
  if (!ev) return false;
  if (!rare && !testMode()) return false;
  if (reducedMotion()) return !!rare;
  const fresh = recordRare(ev.id);
  try { ev.run(); } catch { /* украшение */ }
  const card = h("div", { class: ["funnyEvent", "rare", net > 0 ? "up" : "down"], role: "status" },
    h("div", { class: "inner" },
      h("div", { class: "eyebrow" }, "Редкое событие · примерно 1 раз на 500 раундов"),
      h("b", { class: "rare-title" }, ev.title),
      h("p", {}, ev.text + (rare ? " Если это ваша первая такая редкость — премия 1 000 ЛК уже на счету, а офис узнает о ней по телевизору." : fresh ? " Записано в журнал редкостей (профиль)." : ""))));
  card.addEventListener("click", () => card.remove());
  setTimeout(() => { document.body.appendChild(card); later(card, 7000); }, 700);
  return true;
}
