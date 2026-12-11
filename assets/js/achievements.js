// Ачивки: выполнение проверяет база (rpc_achievements_check), награда в ЛК приходит один раз.
// Сайт только просит «проверь меня» после раунда и при входе — подделать ачивку из браузера нельзя.
import { rpc } from "./api.js?v=2.9.0";
import { h, fmt } from "./ui.js?v=2.9.0";
import { avatarWithFrame, nameplate } from "./cosmetics.js?v=2.9.0";

let app = null, toast = () => {}, timer = 0, pending = null, again = false, last = null;

let session = 0;
export function initAchievements(appRef, toastFn) {
  session++;
  clearTimeout(timer);
  pending = last = null;
  again = false;
  app = appRef;
  toast = toastFn;
}

function run() {
  if (pending) return pending;
  clearTimeout(timer);
  const current = session;
  pending = check(current).finally(() => {
    if (current !== session) return;
    pending = null;
    if (again) { again = false; schedule(); }
  });
  return pending;
}
async function check(current) {
  const player = app?.me?.id;
  try {
    const r = await rpc("rpc_achievements_check");
    if (current !== session || player !== app?.me?.id) return;
    last = r;
    for (const a of r.new || []) toast(`🏅 Ачивка «${a.title}» ${a.icon} — +${fmt(a.reward)} ЛК на счёт.`, "ok");
    if ((r.new || []).length && Number.isFinite(Number(r.balance))) app?.setBalance?.(Number(r.balance));
  } catch { /* ачивки не должны мешать игре */ }
}
function schedule(ms = 900) { clearTimeout(timer); timer = setTimeout(() => { if (pending) again = true; else if (app?.me) void run(); }, ms); }
// Вызывается после каждого засчитанного раунда. Небольшая задержка: несколько раундов подряд — одна проверка.
export function afterRound() { if (app) schedule(); }
export function checkNow() { if (app) return run(); }

const pct = (a) => a.goal ? Math.min(100, Math.round((Number(a.progress) || 0) / Number(a.goal) * 100)) : 0;
export function achievementsCard() {
  const body = h("div", { class: "ach-grid" }, h("p", { class: "muted" }, "Отдел кадров поднимает личное дело…"));
  const count = h("b", { class: "num" }, "…");
  const card = h("div", { class: "card stack ach-card" },
    h("div", { class: "row between" }, h("div", {}, h("div", { class: "eyebrow" }, "Отдел наград и взысканий"), h("h3", {}, "Ачивки")), count),
    h("p", { class: "muted egg-small" }, "Выполнение проверяет база по вашим раундам — подделать нельзя. За каждую ачивку — ЛК на счёт, один раз."),
    body);
  (async () => {
    try { await run(); } catch { /* ниже покажем, что есть */ }
    const r = last;
    if (!r) { body.replaceChildren(h("p", { class: "muted" }, "Отдел кадров сейчас на обеде. Загляните позже.")); return; }
    count.textContent = r.earned + " из " + r.total;
    body.replaceChildren(...r.list.map((a) => h("div", { class: ["ach", a.earnedAt ? "got" : ""] },
      h("div", { class: "ach-icon" }, a.icon),
      h("div", { class: "ach-text" },
        h("b", {}, a.title),
        h("span", { class: "muted" }, a.description),
        a.earnedAt
          ? h("small", { class: "ach-date" }, "Выдана " + new Date(a.earnedAt).toLocaleDateString("ru-RU", { day: "numeric", month: "long" }))
          : a.goal && a.goal > 1 ? h("div", { class: "ach-bar", title: fmt(a.progress || 0) + " из " + fmt(a.goal) }, h("i", { style: { width: pct(a) + "%" } })) : null),
      h("div", { class: "ach-reward num" }, "+" + fmt(a.reward)))));
  })();
  return card;
}

export async function topBoard() {
  const r = await rpc("rpc_achievements_top");
  const players = r.players || [];
  const medals = ["🥇", "🥈", "🥉"];
  return players.map((p, i) => h("div", { class: "rating-row" },
    h("div", { class: "rating-rank" }, p.n > 0 ? medals[i] || "#" + (i + 1) : "—"),
    avatarWithFrame(p, "md"),
    h("div", { class: "rating-person" }, nameplate(p),
      h("span", { class: "muted ach-icons" }, (p.icons || []).join(" ") || "Наград пока нет. Отдел кадров ждёт.")),
    h("div", { class: "rating-stat" }, h("strong", { class: "num gold" }, p.n + " / " + r.total), h("small", {}, "ачивок")),
    h("div", { class: "rating-stat hide-mobile" }, h("strong", { class: "num" }, "+" + fmt(p.earned)), h("small", {}, "ЛК наградами"))));
}
