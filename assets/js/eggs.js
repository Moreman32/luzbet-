// Пасхалки конторы. Без денег, только слава: журнал находок хранится в этом браузере и виден в профиле.
// 1) SQL в любом поле ввода; 2) семь кликов по логотипу → «Отдел жалоб»; 3) код Konami → «режим главбуха».
import { h } from "./ui.js?v=2.5.1";

const KEY = "lb-eggs";
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; } };
const save = (list) => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* приватный режим */ } };

export const EGGS = [
  ["drop", "Хулиган базы данных", "Попытался удалить таблицу"],
  ["select", "Аналитик без допуска", "Сделал SELECT прямо в кассе"],
  ["logo", "Дятел-любитель", "Семь раз постучал в логотип"],
  ["complaint", "Профессиональный жалобщик", "Подал жалобу в отдел жалоб"],
  ["buh", "Заместитель главбуха", "Вспомнил секретный код"],
];
export const RARE = [
  ["roulette", "Шарик пробил экран"], ["crash", "Ракета вышла на орбиту"], ["bj", "Дилер ушёл на перекур"],
  ["dice", "Кубик встал на ребро"], ["mines", "Сапёр вынес бомбу"], ["slots", "Автомат выдал чек"],
  ["plinko", "Шариковый дождь"], ["hl", "Колода взорвалась"], ["horse", "Лошадь перепутала направление"],
];
const RARE_KEY = "lb-rare-seen";
export function rareSeen() { try { const ids = RARE.map(([id]) => id); return JSON.parse(localStorage.getItem(RARE_KEY) || "[]").filter((x) => ids.includes(x)); } catch { return []; } }
export function recordRare(id) {
  const list = rareSeen();
  if (list.includes(id)) return false;
  try { localStorage.setItem(RARE_KEY, JSON.stringify([...list, id])); } catch { /* приватный режим */ }
  return true;
}
export function eggsFound() { const ids = EGGS.map(([id]) => id); return read().filter((x) => ids.includes(x)); }

let toast = () => {}, modal = null;
function found(id, msg) {
  const list = read(), fresh = !list.includes(id);
  if (fresh) save([...list, id]);
  const egg = EGGS.find(([k]) => k === id), n = eggsFound().length;
  toast(msg + (fresh ? ` 🥚 Пасхалка «${egg[1]}» — ${n} из ${EGGS.length}.` : ""), "ok");
}

// ---------- 1. SQL-хулиган ----------
const DROP = /\b(drop\s+(table|database)|truncate\s+table|delete\s+from)\b/i;
const SELECT = /\bselect\s+(\*|[\w.,\s]+)\s+from\b/i;
const DROP_LINES = [
  "Попытка засчитана. Таблица на месте, реплика хихикает.",
  "DROP TABLE отклонён: таблица в отпуске до 9 января.",
  "Служба безопасности записала. Бэкап сделан ещё вчера, в 03:00.",
  "Мастер не позволил, второй мастер тоже. Master-master, детка.",
];
const SELECT_LINES = [
  "SELECT принят. Результат: 0 строк, 1 подозрение.",
  "Запрос ушёл на реплику. Реплика отстаёт на 3 праздничных дня.",
  "EXPLAIN показал full scan вашей совести.",
  "Индекс не найден. Найден только оливье.",
];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const seen = new WeakMap();
function onInput(e) {
  const el = e.target;
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) || el.type === "password") return;
  const v = el.value || "", kind = DROP.test(v) ? "drop" : SELECT.test(v) ? "select" : null;
  if (!kind || seen.get(el) === kind + v) return;
  seen.set(el, kind + v);
  found(kind, "🛡 " + pick(kind === "drop" ? DROP_LINES : SELECT_LINES));
}

// ---------- 2. Логотип: семь кликов → отдел жалоб ----------
let clicks = 0, clickTimer = 0;
const LOGO_LINES = { 3: "Логотип просит не стучать: он и так открыт.", 5: "Ещё два раза — и вызываем отдел жалоб." };
function onClick(e) {
  const logo = e.target.closest?.(".hdr .logo");
  if (!logo) return;
  clearTimeout(clickTimer);
  clickTimer = setTimeout(() => { clicks = 0; }, 2500);
  clicks++;
  logo.classList.remove("egg-wiggle"); void logo.offsetWidth; logo.classList.add("egg-wiggle");
  if (LOGO_LINES[clicks]) toast("🪵 " + LOGO_LINES[clicks]);
  if (clicks >= 7) { e.preventDefault(); clicks = 0; found("logo", "🪵 Не тыкать! Ладно, отдел жалоб к вашим услугам."); complaintForm(); }
}
const TOPICS = [
  "Рулетка крутится не в ту сторону", "Мандарины кислые", "Касса подозрительно честная",
  "Эксперт хамит, но по делу", "Ведущий на ТВ смешнее меня", "Блэкджек знает, что у меня 16",
];
const VERDICTS = [
  "Срок рассмотрения — до следующего високосного года.", "Передана в отдел, который рассматривает жалобы на отдел жалоб.",
  "Оснований для удовлетворения нет, но сочувствие выдано в полном объёме.", "Виновный назначен. Им снова оказался понедельник.",
];
function complaintForm() {
  if (!modal) return;
  const topic = h("select", { class: "input" }, TOPICS.map((t) => h("option", {}, t)));
  const text = h("textarea", { class: "input", rows: 3, maxlength: 300, placeholder: "Опишите страдания (не более 300 знаков, всё равно никто не дочитает)" });
  const m = modal(h("div", { class: "stack egg-complaint" },
    h("div", { class: "egg-complaint-head" }, h("small", {}, "ФОРМА Ж-7 · ОТДЕЛ ЖАЛОБ КОНТОРЫ"), h("h3", {}, "Жалоба на работу заведения")),
    h("label", { class: "stack" }, h("span", { class: "muted" }, "На что жалуемся"), topic),
    h("label", { class: "stack" }, h("span", { class: "muted" }, "Подробности"), text),
    h("p", { class: "muted egg-small" }, "Нажимая кнопку, вы соглашаетесь, что жалоба будет рассмотрена с максимальной серьёзностью, доступной в декабре."),
    h("button", { class: "btn primary block", type: "button", onclick: () => {
      m.close();
      found("complaint", `📨 Жалоба № ${1000 + Math.floor(Math.random() * 9000)} «${topic.value}» принята, зарегистрирована и торжественно сожжена. ${pick(VERDICTS)}`);
    } }, "Подать жалобу")));
}

// ---------- 3. Konami → режим главбуха на 30 секунд ----------
const KONAMI = ["arrowup", "arrowup", "arrowdown", "arrowdown", "arrowleft", "arrowright", "arrowleft", "arrowright", "b", "a"];
let pos = 0, buhTimer = 0;
function onKey(e) {
  const k = (e.key || "").toLowerCase();
  const t = e.target;
  if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement) { pos = 0; return; }
  pos = k === KONAMI[pos] ? pos + 1 : k === KONAMI[0] ? 1 : 0;
  if (pos === KONAMI.length) { pos = 0; buhMode(); }
}
function buhMode() {
  clearTimeout(buhTimer);
  document.querySelector(".egg-buh-bar")?.remove();
  document.body.classList.add("egg-buh");
  const bar = h("div", { class: "egg-buh-bar", role: "status" },
    h("b", {}, "1С:Касса LuzBet"), h("span", {}, "Редакция 8.3 · Проведение документов… Не выключайте компьютер, главбух смотрит."),
    h("button", { class: "egg-buh-x", type: "button", "aria-label": "Выйти из режима главбуха", onclick: endBuh }, "×"));
  document.body.appendChild(bar);
  found("buh", "📒 Режим главбуха включён на 30 секунд. Все выигрыши проводятся задним числом.");
  buhTimer = setTimeout(endBuh, 30000);
}
function endBuh() {
  clearTimeout(buhTimer);
  document.body.classList.remove("egg-buh");
  document.querySelector(".egg-buh-bar")?.remove();
}

let installed = false;
export function installEggs(toastFn, modalFn) {
  toast = toastFn; modal = modalFn;
  if (installed) return;
  installed = true;
  document.addEventListener("change", onInput, true);
  document.addEventListener("input", (e) => { clearTimeout(e.target.__eggT); e.target.__eggT = setTimeout(() => onInput(e), 700); }, true);
  document.addEventListener("click", onClick, true);
  document.addEventListener("keydown", onKey);
}

// Журнал находок для профиля.
export function eggsCard() {
  const got = eggsFound();
  return h("div", { class: "card stack egg-journal" },
    h("div", { class: "row between" }, h("h3", {}, "Журнал пасхалок"), h("b", { class: "num" }, got.length + " из " + EGGS.length)),
    h("p", { class: "muted egg-small" }, "Контора спрятала несколько секретов. Подсказки не выдаются, взятки не принимаются."),
    h("ul", { class: "egg-list" }, EGGS.map(([id, name, how]) => got.includes(id)
      ? h("li", { class: "got" }, h("b", {}, "🥚 " + name), h("span", { class: "muted" }, how))
      : h("li", {}, h("b", {}, "❔ ???"), h("span", { class: "muted" }, "Ещё не найдено")))),
    h("div", { class: "row between egg-rare-head" }, h("h3", {}, "Журнал редкостей"), h("b", { class: "num" }, rareSeen().length + " из " + RARE.length)),
    h("p", { class: "muted egg-small" }, "Событие случается примерно раз на 500 раундов. Увидеть все девять — задача на всю зиму."),
    h("ul", { class: "egg-list" }, RARE.map(([id, name]) => rareSeen().includes(id)
      ? h("li", { class: "got" }, h("b", {}, "✨ " + name))
      : h("li", {}, h("b", {}, "❔ ???")))));
}
