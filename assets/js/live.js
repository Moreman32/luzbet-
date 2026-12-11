import { avatarWithFrame, nameplate } from "./cosmetics.js?v=2.9.0";
// «Сейчас в эфире LuzBet TV» на сайте: викторина (ответить кнопкой) и челлендж часа.
// Опрос rpc_tv_live: раз в 10 секунд, во время открытой викторины — раз в 3 секунды; в фоне — пауза.
import { rpc } from "./api.js?v=2.9.0";
import { h, fmt } from "./ui.js?v=2.9.0";

const LETTERS = ["A", "B", "C", "D"];
let lastSig = "", app = null, toast = () => {}, data = null, skew = 0, timer = 0, clock = 0, box = null, sending = false, hiddenQuiz = null;
const told = new Set();

let session = 0, polling = false;
function visibility() {
  clearTimeout(timer);
  if (!document.hidden) void poll();
}
export function stopLive() {
  session++;
  document.removeEventListener("visibilitychange", visibility);
  clearTimeout(timer);
  clearInterval(clock);
  clock = 0;
  polling = sending = false;
  data = app = hiddenQuiz = null;
  box?.remove();
  box = null;
  lastSig = "";
  told.clear();
}
export function installLive(appRef, toastFn) {
  stopLive();
  app = appRef;
  toast = toastFn;
  document.addEventListener("visibilitychange", visibility);
  poll();
}

const now = () => Date.now() + skew;
function schedule(ms) { clearTimeout(timer); timer = setTimeout(poll, ms); }

async function poll() {
  if (!app?.me || document.hidden || polling) return;
  const current = session;
  polling = true;
  try {
    const fresh = await rpc("rpc_tv_live");
    if (current !== session) return;
    data = fresh;
    skew = Date.parse(data.server_time) - Date.now();
    app.shopGifts(data.shop_gifts);
    notify();
    render();
  } catch { /* эфир — украшение, кассе не мешает */ }
  if (current !== session) return;
  polling = false;
  const fast = data?.quiz?.open || (data?.quiz && data.quiz.my_reward === null && data.quiz.my_choice !== null);
  if (!document.hidden) schedule(fast ? 3000 : 10000);
}

// Награды: тост и обновление баланса один раз.
function notify() {
  const q = data?.quiz, c = data?.challenge;
  // Призы за прошлые вопросы этой же викторины (сейчас уже идёт следующий).
  for (const r of data?.rewards || []) {
    if (told.has("q" + r.id)) continue;
    told.add("q" + r.id);
    toast(`🧠 Викторина: ${r.place}-е место — +${fmt(r.reward)} ЛК на счёт!`, "ok");
    void app.refreshMe?.();
  }
  if (q && q.my_reward > 0 && !told.has("q" + q.id)) {
    told.add("q" + q.id);
    toast(`🧠 Викторина: ${q.my_place}-е место — +${fmt(q.my_reward)} ЛК на счёт!`, "ok");
    void app.refreshMe?.();
  }
  if (c && c.mine && !told.has("c" + c.id)) {
    told.add("c" + c.id);
    toast(`🏆 Челлендж часа выполнен — +${fmt(c.reward)} ЛК на счёт!`, "ok");
    void app.refreshMe?.();
  }
}

async function answer(i) {
  const q = data?.quiz;
  if (!q || !q.open || q.my_choice !== null || sending) return;
  const current = session;
  sending = true;
  q.my_choice = i;
  render();
  try {
    await rpc("rpc_quiz_answer", { p_quiz: q.id, p_choice: i });
    if (current !== session) return;
    toast("Ответ принят. Итоги — на LuzBet TV и здесь после таймера.");
  } catch (e) {
    if (current !== session) return;
    if (e.code === "already_answered") toast("Вы уже ответили на этот вопрос.");
    else if (e.code === "quiz_closed") { toast("Время вышло — ответ не принят."); q.my_choice = null; }
    else { toast(e.message, "error"); q.my_choice = null; }
  } finally {
    if (current === session) {
      sending = false;
      render();
      if (!document.hidden) schedule(1500);
    }
  }
}

function left(iso) {
  const s = Math.max(0, Math.ceil((Date.parse(iso) - now()) / 1000));
  return s >= 60 ? Math.ceil(s / 60) + " мин" : "0:" + String(s).padStart(2, "0");
}

const isClosed = (q) => !q.open || Date.parse(q.closes_at) <= now();
function footText(q) {
  const closed = isClosed(q);
  if (!closed) return q.my_choice === null
    ? `Осталось ${left(q.closes_at)} · первые трое правильных: ${q.prizes.map(fmt).join(" / ")} ЛК`
    : `Ответ ${LETTERS[q.my_choice]} принят · итоги через ${left(q.closes_at)}`;
  if (q.correct === null) return "Время вышло. Считаем ответы…";
  if (q.my_choice === null) return `Правильный ответ — ${LETTERS[q.correct]}.`;
  if (q.my_choice !== q.correct) return `Неверно. Правильный ответ — ${LETTERS[q.correct]}.`;
  if (q.my_reward === null) return "Верно! Подводим итоги…";
  return q.my_reward > 0 ? `Верно! ${q.my_place}-е место — +${fmt(q.my_reward)} ЛК.` : "Верно, но трое оказались быстрее.";
}

function quizCard(q, winners) {
  const closed = isClosed(q);
  const opts = q.options.map((o, i) => h("button", {
    class: ["lv-opt", q.my_choice === i && "mine", closed && q.correct === i && "ok", closed && q.correct !== null && q.my_choice === i && q.correct !== i && "bad"],
    disabled: closed || q.my_choice !== null || sending ? true : null,
    onclick: () => answer(i),
  }, h("i", {}, LETTERS[i]), h("span", {}, o)));
  return h("div", { class: "lv-quiz" },
    h("div", { class: "lv-head" }, h("b", {}, "📺 Викторина в эфире"),
      h("button", { class: "lv-x", title: "Скрыть", "aria-label": "Скрыть викторину", onclick: () => { hiddenQuiz = q.id; render(); } }, "×")),
    h("p", { class: "lv-q" }, q.question),
    h("div", { class: "lv-opts" }, ...opts),
    h("p", { class: "lv-foot" }, footText(q)),
    closed && winners?.length ? h("ol", { class: "lv-winners" }, winners.map((w) =>
      h("li", { class: "row" }, w.author ? [avatarWithFrame(w.author, "sm"), nameplate(w.author)] : w.name,
        h("span", { class: "gold" }, "+" + fmt(w.reward) + " ЛК")))) : null);
}

function challengeLine(c) {
  if (c.won) return h("div", { class: ["lv-ch", "won"] }, c.mine ? `🏆 Вы выполнили челлендж часа: +${fmt(c.reward)} ЛК` : `🏆 Челлендж часа «${c.title}» уже выполнен`,
    !c.mine && c.winner_person ? nameplate(c.winner_person) : !c.mine && c.winner ? " · " + c.winner : null);
  return h("div", { class: "lv-ch" }, h("b", {}, "🎯 Челлендж часа: "), c.title,
    h("span", {}, ` · +${fmt(c.reward)} ЛК первому` + (c.min_bet > 1 ? ` · ставка от ${fmt(c.min_bet)} ЛК` : "") + ` · ещё ${left(c.ends_at)}`));
}

function render() {
  const q = data?.quiz && data.quiz.id !== hiddenQuiz ? data.quiz : null, c = data?.challenge;
  if (!q && !c) { box?.remove(); box = null; lastSig = ""; clearInterval(clock); clock = 0; return; }
  const sig = JSON.stringify([q, c, sending, q && isClosed(q), data?.quiz_winners]);
  if (box && sig === lastSig) return tick();
  lastSig = sig;
  if (!box) { box = h("aside", { id: "lbLive", "aria-live": "polite" }); document.body.append(box); }
  box.classList.toggle("has-quiz", !!q);
  box.replaceChildren(...[q && quizCard(q, data?.quiz_winners), c && challengeLine(c)].filter(Boolean));
  // Таймер тикает каждую секунду между опросами: меняется только текст, кнопки не пересоздаются (не теряем клик).
  box.dataset.closed = q && isClosed(q) ? "1" : "";
  if (q && q.open && !clock) clock = setInterval(tick, 1000);
  if ((!q || !q.open) && clock) { clearInterval(clock); clock = 0; }
}
function tick() {
  const q = data?.quiz;
  if (document.hidden || !box || !q) return;
  if (isClosed(q) && !box.dataset.closed) { lastSig = ""; return render(); }
  const f = box.querySelector(".lv-foot");
  if (f) f.textContent = footText(q);
}
