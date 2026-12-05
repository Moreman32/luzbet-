// Повтор раунда ведущего «как на сайте» для LuzBet TV.
// replay.html?id=<round> открывает настоящую страницу игры, подставляет сохранённый раунд вместо ответов
// сервера и «нажимает кнопки» так же, как играл ведущий. Новых ставок не делается: все rpc/таблицы
// отвечает этот модуль (api.js в режиме __lbReplay). Старт — по сообщению {type:"lb-replay-play"} от ТВ
// или сразу с ?autoplay=1. По окончании родителю уходит {type:"lb-replay-done"}.
import { SUPABASE_URL, SUPABASE_KEY } from "./config.js?v=2.6.0";

const P = new URLSearchParams(location.search);
const ID = P.get("id");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const post = (type, extra = {}) => { try { parent.postMessage({ type, id: ID, ...extra }, location.origin); } catch { /* вне iframe */ } };
const nowIso = () => new Date().toISOString();

const VIEWS = { roulette: "roulette", blackjack: "blackjack", crash: "crash", dice: "dice", plinko: "plinko", horse: "horse", higher_lower: "higher-lower", mines: "mines", businka_slots: "slots" };

async function load() {
  // Локальная проверка: ?fixture=/путь.json только на 127.0.0.1.
  if (P.get("fixture") && location.hostname === "127.0.0.1") return (await fetch(P.get("fixture"))).json();
  const r = await fetch(SUPABASE_URL + "/rest/v1/rpc/rpc_tv_host_round", {
    method: "POST", cache: "no-store",
    headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ p_round: ID }),
  });
  const d = await r.json();
  if (!r.ok || !d?.ok) throw new Error(d?.error || "round_not_found");
  return d;
}

// ── Блэкджек: восстановить промежуточные состояния по колоде и ходам (как private.bj_* на сервере) ──
const bjVal = (c) => Math.min((c % 13) + 1, 10);
const bjHard = (cs) => cs.reduce((a, c) => a + bjVal(c), 0);
const bjSoft = (cs) => cs.some((c) => c % 13 === 0) && bjHard(cs) + 10 <= 21;
const bjTotal = (cs) => bjHard(cs) + (bjSoft(cs) ? 10 : 0);
function bjStates(data) {
  const fin = data.round, d = data.deck || [], acts = (data.actions || []).filter((a) => a.seq > 0);
  if (fin.state.hands.length > 1 && !acts.some((a) => a.action === "split")) return [fin];
  const bet = Number(data.request?.bet ?? fin.bet);
  let hands = [{ cards: [d[0], d[2]], bet, status: "playing", doubled: false, split: false, splitAces: false }], active = 0, pos = 4;
  const dealer = [d[1], d[3]];
  if (bjTotal(dealer) === 21 || bjTotal(hands[0].cards) === 21) return [fin];
  let staked = bet;
  const snap = () => {
    const hs = hands.map((x) => ({ ...x, cards: [...x.cards], total: bjTotal(x.cards), soft: bjSoft(x.cards) }));
    const cur = hs[active];
    let allowed = [];
    if (cur && cur.status === "playing") {
      allowed = ["hit", "stand"];
      if (cur.cards.length === 2 && !cur.splitAces) allowed.push("double");
      if (hs.length === 1 && cur.cards.length === 2 && bjVal(cur.cards[0]) === bjVal(cur.cards[1])) allowed.push("split");
    }
    return { ...fin, status: "active", payout: 0, bet: staked,
      state: { phase: "PLAYER_TURN", dealer: [dealer[0]], dealerTotal: bjTotal([dealer[0]]), holeHidden: true, hands: hs, active, allowed } };
  };
  const out = [snap()];
  for (const a of acts) {
    const hd = hands[active];
    if (!hd) break;
    if (a.action === "hit") {
      hd.cards.push(d[pos++]);
      if (bjTotal(hd.cards) > 21) hd.status = "bust"; else if (bjTotal(hd.cards) === 21) hd.status = "stood";
    } else if (a.action === "stand") hd.status = "stood";
    else if (a.action === "double") {
      hd.cards.push(d[pos++]); staked += hd.bet; hd.bet *= 2; hd.doubled = true;
      hd.status = bjTotal(hd.cards) > 21 ? "bust" : "stood";
    } else if (a.action === "split") {
      const aces = hd.cards[0] % 13 === 0, c1 = d[pos++], c2 = d[pos++];
      staked += hd.bet;
      const mk = (x, y) => ({ cards: [x, y], bet: hd.bet, doubled: false, split: true, splitAces: aces, status: aces || bjTotal([x, y]) === 21 ? "stood" : "playing" });
      hands = [mk(hd.cards[0], c1), mk(hd.cards[1], c2)];
    }
    while (active < hands.length && hands[active].status !== "playing") active++;
    out.push(active >= hands.length ? fin : snap());
  }
  if (out[out.length - 1] !== fin) out.push(fin);
  return out;
}

// ── Больше/меньше: состояния по колоде и угадываниям (как private.hl3_* на сервере) ──
const hlCard = (c) => ({ id: c, rank: (c % 13) + 2, suit: "SHDC"[Math.floor(c / 13)] });
function hlStates(data) {
  const fin = data.round, d = data.deck || [], pct = Number(data.rules?.rules?.payoutPct ?? 97);
  const guesses = (data.actions || []).filter((a) => a.action === "higher" || a.action === "lower");
  let pos = 1, cur = d[0], num = 1, den = 1, wins = 0;
  const hist = [hlCard(cur)];
  const options = () => {
    const rest = d.slice(pos);
    return { higher: rest.filter((x) => x % 13 > cur % 13).length, lower: rest.filter((x) => x % 13 < cur % 13).length, total: rest.filter((x) => x % 13 !== cur % 13).length };
  };
  const snap = () => ({ ...fin, status: "active", payout: 0,
    state: { current: hlCard(cur), history: [...hist], wins, multiplier: wins ? Math.round(Math.min((pct * den) / (100 * num), 10000) * 1e4) / 1e4 : 1,
      pathProbability: num / den, remaining: d.length - pos, options: options(), phase: "PLAYING" } });
  const out = [snap()];
  for (const g of guesses) {
    const o = options();
    while (pos < d.length && d[pos] % 13 === cur % 13) pos++;
    const nxt = d[pos++];
    const ok = g.action === "higher" ? nxt % 13 > cur % 13 : nxt % 13 < cur % 13;
    hist.push(hlCard(nxt)); cur = nxt;
    if (!ok) { out.push(fin); return out; }
    num *= o[g.action]; den *= o.total; wins++;
    out.push(snap());
  }
  out.push(fin);
  return out;
}

// ── Подмена сервера ──
function makeReplay(data) {
  const fin = data.round, game = fin.game, req = data.request || {};
  const t0 = { v: Date.now() };
  const crashTarget = () => {
    const st = fin.state || {};
    const m = st.phase === "CASHED" ? Number(st.cashout) : Number(st.crash) + 0.01;
    return Math.max(0, Math.log(Math.max(1, m)) / 0.00006) + 250;
  };
  const crashRound = () => (Date.now() - t0.v >= crashTarget()
    ? { ...fin, state: { ...fin.state, startedAt: new Date(t0.v).toISOString() } }
    : { ...fin, status: "active", payout: 0, state: { phase: "RUNNING", auto: fin.state?.auto ?? null, startedAt: new Date(t0.v).toISOString() } });
  const steps = game === "blackjack" ? bjStates(data) : game === "higher_lower" ? hlStates(data) : null;
  let step = 0;
  const next = () => ({ ok: true, replayed: false, round: steps[Math.min(++step, steps.length - 1)] });
  const rpc = async (name) => {
    await wait(120);
    switch (name) {
      case "rpc_blackjack_start": case "rpc_higher_lower_start": step = 0; return { ok: true, replayed: false, round: steps[0] };
      case "rpc_blackjack_action": case "rpc_higher_lower_guess": return next();
      case "rpc_higher_lower_cashout": return { ok: true, replayed: false, round: fin };
      case "rpc_crash_start": t0.v = Date.now(); return { ok: true, replayed: false, round: crashRound(), serverNow: nowIso() };
      case "rpc_crash_status": return { ok: true, round: crashRound(), serverNow: nowIso() };
      case "rpc_dice_roll": case "rpc_plinko_drop": case "rpc_horse_bet": case "rpc_roulette_spin": case "rpc_slots_spin":
        return { ok: true, replayed: false, round: fin };
      case "rpc_roulette_recent": case "rpc_achievements_top": return [];
      case "rpc_ny_mandarins": return { spots: [], won: null };
      default: return { ok: true };
    }
  };
  const query = (table) => {
    const q = {
      select: () => q, eq: () => q, neq: () => q, in: () => q, order: () => q, limit: () => q, gte: () => q, lte: () => q,
      single: async () => ({ data: table === "game_rule_versions" ? { id: data.rules?.id, rules: data.rules?.rules || {} } : null, error: null }),
      maybeSingle: async () => ({ data: table === "game_rule_versions" ? { id: data.rules?.id, rules: data.rules?.rules || {} } : null, error: null }),
      then: (ok, bad) => Promise.resolve({ data: [], error: null }).then(ok, bad),
    };
    return q;
  };
  const sb = { from: query, rpc: async (n, a) => ({ data: await rpc(n, a), error: null }),
    auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
    channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {} };
  return { rpc, sb, steps, game, req };
}

// Поля ставки и выбора игрока — заранее в localStorage (ключи lb2:*), как будто игрок их уже выставил.
function preset(game, req) {
  const set = (k, v) => { try { localStorage.setItem("lb2:" + k, JSON.stringify(v)); } catch { /* приватный режим */ } };
  set("muted", true);
  switch (game) {
    case "dice": set("bet-dice", req.bet); set("dice-chance", req.chance); set("dice-dir", req.direction); break;
    case "plinko": set("bet-plinko", req.bet); set("plinko-risk", req.risk); break;
    case "horse": set("horse-stakes", Object.fromEntries((Array.isArray(req) ? req : []).map((b) => [b.h, b.a]))); break;
    case "roulette": set("rl-last", Array.isArray(req) ? req : []); break;
    case "crash": set("bet-crash", req.bet); set("crash-auto-on", req.auto != null); if (req.auto != null) set("crash-auto", req.auto / 100); break;
    case "blackjack": set("bj-bet", req.bet); break;
    case "higher_lower": set("bet-hl", req.bet); break;
    case "mines": set("bet-mines", req.bet); break;
    case "businka_slots": set("bet-slots", req.bet); break;
  }
}

const byText = (text) => [...document.querySelectorAll("button")].find((b) => b.textContent.trim().startsWith(text));
async function click(find, timeout = 6000) {
  const t = Date.now();
  for (;;) {
    const b = typeof find === "string" ? byText(find) : find();
    if (b && !b.disabled) { b.click(); return true; }
    if (Date.now() - t > timeout) return false;
    await wait(100);
  }
}

async function drive(R, data) {
  const acts = (data.actions || []).filter((a) => a.seq > 0);
  switch (R.game) {
    case "dice": await click("Бросить кости"); break;
    case "plinko": await click("Бросить шарик"); break;
    case "horse": await click("Принять ставку"); break;
    case "roulette": await click("Повторить"); await wait(700); await click("Крутить"); break;
    case "crash": await click("Купить ЛК по рынку"); break;
    case "blackjack": {
      await click("Раздать");
      const label = { hit: "Ещё", stand: "Хватит", double: "Удвоить", split: "Сплит" };
      for (const a of acts) { await wait(1300); await click(label[a.action]); }
      break;
    }
    case "higher_lower": {
      await click(() => document.querySelector(".hl-start"));
      for (const a of acts.filter((x) => x.action === "higher" || x.action === "lower")) {
        await wait(1100);
        await click(() => document.querySelector(".hl-choice." + a.action));
      }
      if (data.round.state?.phase === "CASHED") { await wait(1100); await click(() => document.querySelector(".hl-cash")); }
      break;
    }
  }
}

async function main() {
  document.body.classList.add("tv-replay");
  const root = document.getElementById("app");
  let data;
  try { data = await load(); } catch (e) { post("lb-replay-error", { error: String(e.message || e) }); root.textContent = "Повтор недоступен."; return; }
  const R = makeReplay(data);
  preset(R.game, R.req);
  globalThis.__lbReplay = R;
  const fin = data.round;
  const before = Number(fin.balance) - Number(fin.payout) + Number(fin.bet);
  const me = { balance: before, activeRounds: [], username: "saas_vedushiu", displayName: "Ведущий Саас", role: "player" };
  const app = { me, root, cleanup: null, balanceEl: null, setBalance(v) { if (v != null) me.balance = v; }, async refreshMe() { return me; }, go() {}, route() {} };
  const view = VIEWS[R.game];
  if (!view) { post("lb-replay-error", { error: "game" }); return; }
  const mod = await import("./views/" + view + ".js?v=2.6.0");
  const page = document.createElement("main");
  page.className = "page";
  root.replaceChildren(page);
  await mod.mount(page, { app });
  // На ТВ временно без кошек: эмодзи кошки и кличку «Бусинка» на странице заменяем.
  const noCats = (n) => {
    const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
    for (let t = w.nextNode(); t; t = w.nextNode()) {
      if (/[🐈🐱😺😸🐾]|Бусинк/u.test(t.data)) t.data = t.data.replace(/[🐈🐱😺😸]/gu, "🐎").replace(/🐾/gu, "").replace(/Бусинк[а-я]*/gu, "Тёмная лошадка");
    }
  };
  noCats(document.body);
  new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((x) => noCats(x.nodeType === 3 ? x.parentNode || document.body : x)))).observe(document.body, { childList: true, subtree: true, characterData: true });
  post("lb-replay-ready", { game: R.game });
  let started = false;
  const go = async () => {
    if (started) return;
    started = true;
    await drive(R, data);
    // «Готово» — когда раунд на странице завершён (у каждой игры свой финал анимации).
    await wait(R.game === "horse" ? 6000 : R.game === "roulette" ? 7000 : R.game === "crash" ? 1500 : 2500);
    post("lb-replay-done", { game: R.game });
  };
  if (P.get("autoplay") === "1") go();
  else addEventListener("message", (e) => { if (e.origin === location.origin && e.data?.type === "lb-replay-play") go(); }, { once: false });
}
main();
