import { attachNight } from "./night-shift.js";
import { attachVaults } from "./site-vaults.js";
// Observations only. Solutions, counters, route tickets and elapsed-time checks live in Postgres.
import { rpc } from './api.js?v=2.9.1';
import { h, fmt } from './ui.js?v=2.9.1';

export function mountExtraEggs(route, { toast, modal, setBalance }) {
  const controller = new AbortController(), { signal } = controller;
  let live = true, ticket, chain = Promise.resolve(), buffer = '', hoverTimer, idleTimer, consoleBox;
  let lastActivity = 0, hovered = false;
  const timers = new Set(), bulbs = new Set(), awarded = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); if (live) fn(); }, ms); timers.add(t); return t; };
  const observe = (event, data = {}) => {
    const task = chain.then(async () => {
      if (!live || !ticket || document.hidden) return null;
      try {
        const r = event==='night'
          ? await rpc('rpc_night_shift',{p_ticket:ticket,p_lock:data.id,p_answer:data.answer})
          : event==='vault'
          ? await rpc('rpc_site_vault',{p_ticket:ticket,p_lock:data.id,p_answer:data.answer})
          : await rpc('rpc_egg_extra', { p_event: event, p_data: { ...data, ticket } });
        if (!live) return null;
        if (r?.fresh && event !== "vault") {
          awarded.add(r.id);
          toast(`🥚 Пасхалка «${r.title}» — ${r.found} из ${r.total} · +${fmt(r.reward)} ЛК`, 'ok');
        }
        if (r?.message && r.ok) toast(r.message, 'ok');
        if (r?.balance != null) setBalance(r.balance);
        return r;
      } catch { return null; }
    });
    chain = task.catch(() => null);
    return task;
  };
  chain = rpc('rpc_egg_extra', { p_event: 'visit', p_data: { route } }).then((r) => {
    if (!live) return;
    ticket = r?.ticket;
    if (route === 'host') void observe('host');
  }).catch(() => {});
  const listen = (target, type, fn, options = {}) => target.addEventListener(type, fn, { ...options, signal });
  const editable = (t) => t?.closest?.('input,textarea,select,[contenteditable="true"],[role="textbox"]');
  function idleReset() {
    clearTimeout(idleTimer);
    if (route === 'lobby' && !document.hidden && !awarded.has('idle_10'))
      idleTimer = later(() => { void observe('idle'); }, 601000);
  }
  function activity() {
    idleReset();
    if (Date.now() - lastActivity > 800) { lastActivity = Date.now(); void observe('activity'); }
  }
  for (const event of ['pointermove', 'pointerdown', 'keydown', 'scroll', 'touchstart']) listen(document, event, activity, { passive: true });
  listen(document, 'visibilitychange', () => { void observe('activity'); idleReset(); });
  idleReset();
  function consoleOpen() {
    if (consoleBox) return;
    const out = h('pre', { class: 'egg-console-output', role: 'status' }, 'Контора SQL · соединение с репликой совести установлено.');
    const input = h('input', { class: 'input', autocomplete: 'off', spellcheck: false, 'aria-label': 'Команда консоли' });
    const submit = async (e) => {
      e.preventDefault();
      const r = await observe('console', { text: input.value });
      if (live) { out.textContent = r?.message || 'ERROR 1142: Отдел кадров не выдал допуск.'; input.value = ''; }
    };
    consoleBox = modal(h('section', { class: 'stack egg-console' }, h('h3', {}, 'Служебная консоль'), out,
      h('form', { class: 'row', onsubmit: submit }, h('label', {}, 'mysql> ', input), h('button', { class: 'btn', type: 'submit' }, 'Выполнить'))), { onClose: () => { consoleBox = null; } });
    later(() => input.focus(), 0);
  }
  listen(document, 'keydown', (e) => {
    if (editable(e.target)) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && route === 'history') {
      e.preventDefault(); void observe('history_ctrl_z'); return;
    }
    if (e.key === '~' || (e.code === 'Backquote' && e.shiftKey)) { e.preventDefault(); consoleOpen(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) { buffer = ''; return; }
    buffer = (buffer + e.key).slice(-16);
    void observe('typing', { text: buffer });
  });
  listen(document, 'click', (e) => {
    const t = e.target;
    if (t.closest?.('.balance-pill')) void observe('balance');
    if (t.closest?.('.ny-snow-btn')) void observe('snow');
    if (route === 'lobby' && t.closest?.('.ny-card-count')) void observe('countdown');
    if (route === 'eggs' && t.closest?.('.hunt h1')) void observe('eggs_title');
    const bulb = t.closest?.('.ny-bulb');
    if (bulb) {
      const all = [...document.querySelectorAll('.ny-bulb')];
      bulbs.add(all.indexOf(bulb)); bulb.classList.add('egg-lit');
      if (bulbs.size === all.length) void observe('garland', { total: all.length, indices: [...bulbs] });
    }
  });
  if (route === 'dice') {
    const playButton = (t) => t?.closest?.('.dice-stage')?.querySelector('button') === t ||
      (t?.matches?.('button') && t.textContent.includes('Бросить кости'));
    const chance = () => document.querySelector('.dice-range')?.value;
    listen(document, 'pointerover', (e) => {
      if (!playButton(e.target) || chance() !== '42') return;
      hovered = true;
      void observe('dice_hover', { chance: chance() }).then((r) => {
        if (!r?.started || !live || !hovered) return;
        hoverTimer = later(() => { if (chance() === '42') void observe('dice_hover', { chance: chance() }); }, 3100);
      });
    });
    const leave = () => { hovered = false; clearTimeout(hoverTimer); void observe('dice_leave'); };
    listen(document, 'pointerout', (e) => { if (playButton(e.target)) leave(); });
    listen(document, 'input', (e) => { if (e.target.matches('.dice-range')) leave(); });
  }
  const cleanup = () => {
    live = false; controller.abort(); for (const t of timers) clearTimeout(t);
    clearTimeout(hoverTimer); clearTimeout(idleTimer); consoleBox?.close();
  };
  cleanup.attach = root => {
    attachVaults(root,route,modal,(id,answer)=>observe('vault',{id,answer}),signal);
    attachNight(root,route,modal,(id,answer)=>observe('night',{id,answer}),signal);
  };
  return cleanup;
}
