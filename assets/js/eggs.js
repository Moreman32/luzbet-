// Пасхалки конторы. Каждая засчитывается на сервере один раз (rpc_egg_found) и приносит ЛК;
// находки видны в профиле и на LuzBet TV. Локальный журнал — только кэш.
// 1) SQL в любом поле ввода; 2) семь кликов по логотипу → «Отдел жалоб»; 3) код Konami → «режим главбуха».
import { h, fmt } from "./ui.js?v=2.9.1";
import { rpc } from "./api.js?v=2.9.1";
import { sudoNext, eggRank } from "./egg-logic.mjs?v=2.9.1";

const KEY = "lb-eggs";
export const sudoStep = (buffer, key) => sudoNext(buffer, key);
export const eggTitle = eggRank;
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

let toast = () => {}, modal = null, setBalance = () => {};
function coinShower() {
  const box = document.createElement("div");
  box.setAttribute("aria-hidden", "true");
  Object.assign(box.style, { position:"fixed", inset:"0", pointerEvents:"none", zIndex:"9999", overflow:"hidden" });
  document.body.append(box);
  for (let i=0; i<18; i++) {
    const coin = document.createElement("span");
    coin.textContent = "🪙";
    Object.assign(coin.style, { position:"absolute", top:"25%", left:(15+Math.random()*70)+"%", fontSize:(20+Math.random()*25)+"px" });
    box.append(coin);
    coin.animate([{transform:"translateY(-25px) rotate(0deg)",opacity:1},
      {transform:"translateY(70vh) rotate(620deg)",opacity:0}],{duration:1400+Math.random()*1200,delay:i*40,fill:"forwards"});
  }
  setTimeout(()=>box.remove(),3500);
}
function backupProgress() {
  if (document.getElementById("eggBackup")) return;
  const panel=h("aside", { id:"eggBackup", role:"status", style:{
    position:"fixed", left:"50%", top:"18%", transform:"translateX(-50%)",
    zIndex:"9998", background:"#16191e", color:"#f2d89b", border:"1px solid #d5ab63",
    padding:"24px", borderRadius:"12px", width:"min(430px,85vw)", textAlign:"center",
    boxShadow:"0 20px 70px #000b" } },
    h("b", {}, "Тише, идёт бэкап"),
    h("div", { style:{height:"8px",marginTop:"16px",background:"#50535a",borderRadius:"8px",overflow:"hidden"} },
      h("i", { style:{display:"block",height:"100%",width:"0%",background:"#f2d89b"} })));
  document.body.append(panel);
  const fill=panel.querySelector("i");
  fill.animate([{width:"0%"},{width:"100%"}],{duration:4000,fill:"forwards"});
  setTimeout(()=>panel.remove(),4700);
}
const SERVER_EGGS = new Set(["leet", "error404", "devil_dozen", "seed_luzbet", "night_backup"]);
const claimed = new Set();
// Ночной бэкап имеет смысл проверять только в окне 03:00–03:10 по Кипру — сервер всё равно перепроверит.
function nicosiaNightWindow() {
  try {
    const [hh, mm] = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Nicosia", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date()).split(":").map(Number);
    return hh === 3 && mm < 10;
  } catch { return true; }
}
async function claimServer(id) {
  if (claimed.has(id)) return null;
  if (id === "night_backup" && !nicosiaNightWindow()) return null;
  try {
    const session = generation;
    const r = await rpc("rpc_egg_check", { p_egg: id });
    if (session !== generation) return null;
    if (r?.ok) claimed.add(id);
    if (id === "night_backup" && r?.ok) backupProgress();
    if (r?.fresh) toast(`🥚 Пасхалка «${r.title}» — ${r.found} из ${r.total} · +${fmt(r.reward)} ЛК`, "ok");
    if (r?.balance != null) setBalance(r.balance);
    return r;
  } catch { return null; }
}
export const checkEgg = (id) => SERVER_EGGS.has(id) ? claimServer(id) : Promise.resolve(null);
export async function requestEggMotion() {
  if (!("DeviceMotionEvent" in window)) return false;
  if (typeof DeviceMotionEvent.requestPermission === "function") {
    try { return await DeviceMotionEvent.requestPermission() === "granted"; }
    catch { return false; }
  }
  return true;
}
export async function submitEggWord(word) {
  const r = await rpc("rpc_egg_word", { p_word: String(word).trim() });
  if (r?.fresh) toast(`🥚 Пасхалка «${r.title}» — ${r.found} из ${r.total} · +${fmt(r.reward)} ЛК`, "ok");
  if (r?.balance != null) setBalance(r.balance);
  return r;
}

export async function submitTvCode(code) {
  const r = await rpc('rpc_egg_tv_code', { p_code: String(code).trim() });
  if (r?.fresh) toast(`🥚 Пасхалка «${r.title}» — +${fmt(r.reward)} ЛК`, 'ok');
  if (r?.balance != null) setBalance(r.balance);
  return r;
}

// Награда за находку: сервер засчитывает один раз и сам начисляет ЛК.
async function claim(id) {
  try {
    const r = await rpc("rpc_egg_found", { p_egg: id });
    if (r?.balance != null) setBalance(r.balance);
    return r;
  } catch { return null; }
}
async function found(id, msg) {
  const list = read();
  if (!list.includes(id)) save([...list, id]);
  const r = await claim(id);
  const egg = EGGS.find(([k]) => k === id);
  toast(msg + (r?.fresh ? ` 🥚 Пасхалка «${r.title || egg?.[1] || "секрет"}» — ${r.found} из ${r.total}. +${fmt(r.reward)} ЛК` : ""), "ok");
}
// Старые находки из этого браузера (до наград) — отправить на сервер один раз: их тоже оплачивают.
async function syncOld() {
  for (const id of eggsFound()) {
    const r = await claim(id);
    if (r?.fresh) toast(`🥚 За найденную раньше пасхалку «${EGGS.find(([k]) => k === id)[1]}» начислено ${fmt(r.reward)} ЛК.`, "ok");
  }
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
let pos = 0, buhTimer = 0, sudoBuffer = "";
function onKey(e) {
  const k = (e.key || "").toLowerCase();
  const t = e.target;
  if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement) { pos = 0; return; }
  if (k.length === 1 && /^[a-z]$/.test(k)) {
    sudoBuffer = sudoStep(sudoBuffer, k);
    if (sudoBuffer === "sudo") {
      sudoBuffer = "";
      toast("⛔ Пользователь не в sudoers. Инцидент будет зарегистрирован.");
      void found("sudo", "Попытка повышения полномочий зафиксирована.");
    }
  } else sudoBuffer = "";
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

let installed = false, scanTimer = 0, generation = 0;
export function stopEggScan() {
  generation++;
  clearInterval(scanTimer);
  scanTimer = 0;
  claimed.clear();
}
export function installEggs(toastFn, modalFn, setBalanceFn) {
  toast = toastFn; modal = modalFn; if (setBalanceFn) setBalance = setBalanceFn;
  void syncOld();
  console.info("%c LUZBET / АРХИВ %c\\n Для признаний: luzbet.confess()", "font-weight:bold;font-size:18px", "font-size:13px");
  window.luzbet = Object.freeze({ confess: () => found("devtools", "📋 Признание зарегистрировано. Протокол распечатан и съеден.") });
  stopEggScan();
  const session = generation;
  void checkEgg("night_backup");
  // Finished-round facts and active seed are always verified by Postgres.
  // Run occasionally only while the page is visible; never touch game settlement.
  // Уже найденные серверные пасхалки больше не проверяем.
  const journal = rpc("rpc_egg_journal").then((j) => { if (session !== generation) return; for (const x of j?.items || []) if (x.id && SERVER_EGGS.has(x.id)) claimed.add(x.id); }).catch(() => {});
  const scan = async () => {
    if (document.hidden || claimed.size >= 4 && ["leet", "error404", "devil_dozen", "seed_luzbet"].every((id) => claimed.has(id))) return;
    for (const id of ["leet", "error404", "devil_dozen", "seed_luzbet"]) {
      if (session !== generation || document.hidden) return;
      await checkEgg(id);
    }
  };
  void journal.then(scan);
  scanTimer = setInterval(scan, 120000);
  if (installed) return;
  installed = true;
  window.addEventListener("hashchange", () => { if (scanTimer) void checkEgg("night_backup"); });
  let prev = 0;
  window.addEventListener("devicemotion", (e) => {
    const a = e.accelerationIncludingGravity;
    if (!a) return;
    const strength = Math.sqrt((a.x||0)**2 + (a.y||0)**2 + (a.z||0)**2);
    if (strength > 26 && Date.now() - prev > 12000) {
      prev = Date.now();
      coinShower();
      toast("🪙 Касса высыпала монеты. На баланс это не влияет.");
      void found("shake", "Отдел инвентаризации потрясён.");
    }
  });
  document.addEventListener("change", onInput, true);
  document.addEventListener("input", (e) => { clearTimeout(e.target.__eggT); e.target.__eggT = setTimeout(() => onInput(e), 700); }, true);
  document.addEventListener("click", onClick, true);
  document.addEventListener("keydown", onKey);
}

// Журнал находок для профиля.
// Журнал с сервера: что найдено и сколько заплатили; у ненайденных видна только премия.
export function eggsCard() {
  const word = h("input", { class: "input", placeholder: "Секретное слово", maxlength: 80, autocomplete: "off" });
  const wordSubmit = h("button", { class: "btn sm", onclick: async () => {
    try { const r = await submitEggWord(word.value); toast(r?.fresh ? "Слово принято." : "Слово проверено."); word.value = ""; }
    catch (e) { toast(e.message || "Слово не принято", "error"); }
  } }, "Проверить слово");
  const card = h("div", { class: "card stack egg-journal" }, h("h3", {}, "Журнал пасхалок"), h("p", { class: "muted" }, "Сверяемся с архивом…"));
  rpc("rpc_egg_journal").then((j) => {
    const items = j.items || [], eggs = items.filter((x) => x.kind === "egg"), rare = items.filter((x) => x.kind === "rare");
    const row = (x, icon) => x.title
      ? h("li", { class: "got" }, h("b", {}, icon + " " + x.title + (x.found_at ? " · " + new Date(x.found_at).toLocaleDateString("ru-RU") : "")), h("span", { class: "muted" }, "+" + fmt(x.reward) + " ЛК"))
      : h("li", {}, h("b", {}, "❔ ???"), h("span", { class: "muted" }, (x.level || "секрет") + " · " + fmt(x.reward) + " ЛК"));
    card.replaceChildren(
      h("div", { class: "row between" }, h("h3", {}, "Журнал пасхалок"), h("b", { class: "num" }, eggs.filter((x) => x.title).length + " из " + eggs.length)),
      h("p", { class: "muted" }, `Найдено ${j.found} из ${j.total} · ${eggTitle(j.found, j.total)}`),
      h("div", { class: "row" }, word, wordSubmit),
      h("p", { class: "muted egg-small" }, "Контора спрятала несколько секретов. За каждую находку — премия, а весь офис узнаёт о ней по телевизору."),
      h("a", { class: "btn sm block", href: "#/eggs" }, "🥚 Подсказки и все пасхалки"),
      h("ul", { class: "egg-list" }, eggs.map((x) => row(x, "🥚"))),
      h("div", { class: "row between egg-rare-head" }, h("h3", {}, "Журнал редкостей"), h("b", { class: "num" }, rare.filter((x) => x.title).length + " из " + rare.length)),
      h("p", { class: "muted egg-small" }, "Сервер отмечает случайные редкости и особые исходы завершённых раундов. Премия за каждую — один раз."),
      h("ul", { class: "egg-list" }, rare.map((x) => row(x, "✨"))),
      h("p", { class: "muted egg-small" }, "Всего премий: " + fmt(j.earned) + " ЛК."));
  }).catch(() => card.replaceChildren(h("h3", {}, "Журнал пасхалок"), h("p", { class: "muted" }, "Архив временно недоступен.")));
  return card;
}
