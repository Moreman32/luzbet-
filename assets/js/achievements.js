import { sfx } from './sound.js?v=2.9.1';
import { burst } from './newyear.js?v=2.9.1';
// Ачивки: выполнение проверяет база (rpc_achievements_check), награда в ЛК приходит один раз.
// Сайт только просит «проверь меня» после раунда и при входе — подделать ачивку из браузера нельзя.
import { rpc } from "./api.js?v=2.9.1";
import { h, fmt } from "./ui.js?v=2.9.1";
import { avatarWithFrame, nameplate } from "./cosmetics.js?v=2.9.1";

let app = null, toast = () => {}, timer = 0, pending = null, again = false, last = null;
const observedEggs = new Set();

let session = 0;
export function initAchievements(appRef, toastFn) {
  session++;
  observedEggs.clear();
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
    for (const a of r.new || []) {
      toast(`🏅 Ачивка «${a.title}» ${a.icon} — +${fmt(a.reward)} ЛК на счёт.`, "ok");
      if (a.reward >= 1000) { sfx.bigWin(); burst(innerWidth / 2, innerHeight / 3, 70); }
    }
    for (const e of r.roundEggs || []) if (!observedEggs.has(e.id)) {
      observedEggs.add(e.id);
      toast(`✨ Редкость «${e.title}» — +${fmt(e.reward)} ЛК. Запись внесена в архив.`, "ok");
    }
    if ((r.new || []).length && Number.isFinite(Number(r.balance))) app?.setBalance?.(Number(r.balance));
  } catch { /* ачивки не должны мешать игре */ }
}
function schedule(ms = 900) { clearTimeout(timer); timer = setTimeout(() => { if (pending) again = true; else if (app?.me) void run(); }, ms); }
// Вызывается после каждого засчитанного раунда. Небольшая задержка: несколько раундов подряд — одна проверка.
export function afterRound() { if (app) schedule(); }
export function checkNow() { if (app) return run(); }

const pct = (a) => a.goal ? Math.min(100, Math.round((Number(a.progress) || 0) / Number(a.goal) * 100)) : 0;
export function achievementsCard(initialFilter = "all") {
  const body = h("div", { class: "ach-grid" }, h("p", { class: "muted" }, "Отдел кадров поднимает личное дело…"));
  const count = h("b", { class: "num" }, "…");
  const card = h("div", { class: "card stack ach-card" },
    h("div", { class: "row between" }, h("div", {}, h("div", { class: "eyebrow" }, "Отдел наград и взысканий"), h("h3", {}, "Ачивки")), count),
    h("p", { class: "muted egg-small" }, "Здесь собраны достижения в играх и на бирже. Денежная награда начисляется один раз. За часть достижений выдаётся только значок."),
    body);
  (async () => {
    try { await run(); } catch { /* ниже покажем, что есть */ }
    const r = last;
    if (!r) { body.replaceChildren(h("p", { class: "muted" }, "Отдел кадров сейчас на обеде. Загляните позже.")); return; }
    count.textContent = r.earned + " из " + r.total;
    let filter = initialFilter;
    const market = a => a.id?.startsWith('exchange_');
    const hint = h('p',{class:'muted egg-small'},'Для достижений инвестора держите акции от 30 минут. Для достижений владельца компании нужны сутки с открытия.');
    const sort = h('select', { class: 'input', 'aria-label': 'Сортировка ачивок', onchange: () => draw() },
      h('option', { value: 'catalog' }, 'По каталогу'), h('option', { value: 'near' }, 'Ближе к выполнению'));
    const controls = h('div', { class: 'ach-controls', role: 'group', 'aria-label': 'Фильтр ачивок' });
    const choices = [['all','Все'],['exchange','Биржа'],['earned','Получены'],['progress','В процессе'],['hidden','Секретные']];
    const buttons = choices.map(([id,label]) => h('button', { class: 'btn sm', type: 'button', onclick: () => { filter = id; draw(); } }, label));
    controls.append(...buttons, sort); body.before(controls,hint);
    function draw() {
      hint.hidden = filter !== 'exchange';
      const collection = filter === 'exchange' ? r.list.filter(market) : r.list;
      count.textContent = filter === 'exchange' ? collection.filter(a=>a.earnedAt).length+' из '+collection.length : r.earned+' из '+r.total;
      buttons.forEach((b,i) => { b.classList.toggle('active', choices[i][0] === filter); b.setAttribute('aria-pressed', String(choices[i][0] === filter)); });
      let items = collection.filter((a) => filter === 'all' || filter === 'exchange' || (filter === 'earned' && a.earnedAt) ||
        (filter === 'progress' && !a.earnedAt && !a.hidden) || (filter === 'hidden' && a.hidden));
      if (sort.value === 'near') items = [...items].sort((a,b) => Number(!!a.earnedAt)-Number(!!b.earnedAt) || pct(b)-pct(a));
      body.replaceChildren(...items.map((a) => h('div', { class: ['ach', a.earnedAt ? 'got' : ''] },
        h('div', { class: 'ach-icon' }, a.icon), h('div', { class: 'ach-text' },
          h('b', {}, a.title), market(a) ? h('small', {class:'badge gold'}, 'Биржа') : null, a.hidden ? h('small', { class: 'badge' }, 'секретная') : null,
          h('span', { class: 'muted' }, a.description),
          h('small', { class: 'ach-rarity' }, `Есть у ${a.owners || 0} из ${a.players || 0} игроков`),
          a.earnedAt ? h('small', { class: 'ach-date' }, 'Выдана ' + new Date(a.earnedAt).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }))
          : a.goal && a.goal > 1 ? h('div', { class: 'ach-bar', title: fmt(a.progress || 0) + ' из ' + fmt(a.goal) }, h('i', { style: { width: pct(a) + '%' } })) : null),
        a.reward > 0 ? h('div', { class: 'ach-reward num' }, '+' + fmt(a.reward)) : h('small',{class:'muted'},'Значок'))));
      if (!items.length) body.append(h('p', { class: 'muted' }, 'В этом разделе пока нет записей.'));
    }
    draw();
  })();
  return card;
}

export async function topBoard() {
  const r = await rpc("rpc_achievements_top");
  const players = r.players || [];
  const medals = ["🥇", "🥈", "🥉"];
  return players.map((p, i) => h("div", { class: "rating-row", title: "Секретных ачивок: " + (p.secrets || 0) },
    h("div", { class: "rating-rank" }, p.n > 0 ? medals[i] || "#" + (i + 1) : "—"),
    avatarWithFrame(p, "md"),
    h("div", { class: "rating-person" }, nameplate(p),
      h("span", { class: "muted ach-icons" }, (p.icons || []).join(" ") || "Наград пока нет. Отдел кадров ждёт.")),
    h("div", { class: "rating-stat" }, h("strong", { class: "num gold" }, p.n + " / " + r.total), h("small", {}, "ачивок")),
    h("div", { class: "rating-stat hide-mobile" }, h("strong", { class: "num" }, "+" + fmt(p.earned)), h("small", {}, "ЛК наградами"))));
}
