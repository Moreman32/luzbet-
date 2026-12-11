// API layer. The browser is untrusted: it only sends intents; every number that matters comes back from the DB.
import { SUPABASE_URL, SUPABASE_KEY } from "./config.js?v=2.9.0";

// Режим повтора для LuzBet TV (replay.html): страница игры проигрывает сохранённый раунд ведущего,
// все обращения к серверу отвечает replay-tv.js из записи раунда — новых ставок не делается.
const REPLAY = globalThis.__lbReplay || null;
export const sb = REPLAY ? REPLAY.sb : window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: "luzbet2-auth" },
});

const MESSAGES = {
  quiz_closed: "Время на ответ вышло.",
  already_answered: "Вы уже ответили на этот вопрос.",
  quiz_not_found: "Викторина не найдена.",
  invalid_choice: "Выберите один из вариантов.",
  not_season: "Мандарины ещё не завезли: сезон открывается 1 декабря.",
  too_fast: "Слишком быстро. Склад принимает мандарины не чаще одного раза в 15 секунд.",
  invalid_credentials: "Неверный логин или пароль.",
  too_many_attempts: "Слишком много попыток. Отдел безопасности предлагает выдохнуть 15 минут.",
  service_unavailable: "Касса временно недоступна. Попробуйте чуть позже.",
  insufficient_funds: "Недостаточно ЛК. Финансовый отдел сочувствует, но не более того.",
  bet_limits: "Ставка вне лимитов стола.",
  invalid_bets: "Такую ставку стол не принимает.",
  invalid_action: "Это действие сейчас недоступно.",
  idempotency_conflict: "Повтор запроса с другими данными отклонён.",
  round_not_found: "Раунд не найден.",
  round_finished: "Раунд уже завершён.",
  round_in_progress: "Сначала доиграйте текущую раздачу.",
  already_claimed: "Сегодня помощь уже выдана. Завтра — снова.",
  game_unavailable: "Игра временно закрыта.",
  account_disabled: "Аккаунт отключён.",
  not_authenticated: "Сессия истекла. Войдите снова.",
  no_profile: "Профиль не найден.",
  forbidden: "Недостаточно прав.",
  mfa_required: "Нужно подтверждение вторым фактором (MFA).",
  reason_required: "Укажите причину.",
  invalid_amount: "Некорректная сумма.",
  self_adjustment_forbidden: "Себе начислять нельзя. Даже очень хочется.",
  username_taken: "Такой логин уже занят.",
  invalid_username: "Логин: 3–24 символа, латиница, цифры и _.",
  weak_password: "Пароль: от 8 до 72 символов.",
  shop_host: "Ведущий не может пользоваться магазином.",
  shop_unavailable: "Товар сейчас недоступен.",
  shop_sold_out: "Распродано — все экземпляры уже разобрали.",
  shop_sold_out_today: "На сегодня лимит этой услуги исчерпан. Завтра снова.",
  shop_owned: "Этот товар уже есть у получателя.",
  shop_target: "Выберите активного коллегу.",
  shop_text: "Проверьте длину текста. Переводы строк и управляющие символы не допускаются.",
  shop_option: "Выберите доступный вариант заказа.",
  shop_key: "Этот номер покупки уже использован для другого заказа.",
  shop_kind: "Выберите вид косметики.",
  shop_equip: "Этот товар нужно сначала купить, и он должен подходить к выбранному разделу.",
  shop_order_closed: "Заказ уже завершён или снят.",
  shop_item_settings: "Проверьте цену и даты продажи.",
  invalid_display_name: "Имя: 1–32 символа, без < >.",
  invalid_client_seed: "Client seed: до 64 символов.",
  network: "Нет связи с кассой. Запрос можно безопасно повторить.",
  invalid_bet: "Такую ставку касса не принимает.",
  invalid_guess: "Выберите «больше» или «меньше».",
  choice_unavailable: "Этот вариант невозможен: подходящих карт не осталось.",
  cashout_unavailable: "Забирать пока нечего. Сначала хотя бы один успешный шаг.",
  too_early: "Слишком рано: множитель ещё ×1.00. Даже жадность должна подождать.",
  not_eligible: "Фонд помощи сейчас недоступен: баланс не так плох, кулдаун не прошёл или есть незавершённая игра.",
  event_not_found: "Событие не найдено.",
  betting_closed: "Приём ставок на это событие закрыт.",
  creator_cannot_bet: "На собственное событие ставить нельзя — вы же его и рассчитываете.",
  betting_still_open: "Приём ставок ещё идёт — рассчитать можно только после закрытия.",
  invalid_title: "Название: 3–140 символов, описание — до 600.",
  invalid_options: "Исходов должно быть от 2 до 8, каждый — 1–60 символов.",
  invalid_close_time: "Закрытие ставок — не раньше чем через 5 минут и не позже чем через 60 дней.",
  rate_limited: "Слишком часто. Бухгалтерия не успевает записывать ваши решения.",
};

export class ApiError extends Error {
  constructor(code, extra = {}) { super(MESSAGES[code] || "Что-то пошло не так. Попробуйте ещё раз."); this.code = code; this.extra = extra; }
}

function codeFromMessage(msg = "") {
  const m = String(msg);
  for (const k of Object.keys(MESSAGES)) if (m.includes(k)) return k;
  if (/fetch|network|Failed to fetch|NetworkError/i.test(m)) return "network";
  return "unknown";
}

import { measureRpc } from "./perf.js?v=2.9.0";
export async function rpc(name,args = {}) {
  const start = performance.now();
  let ok = false;
  try {
    const result = await request(name,args);
    ok = true;
    return result;
  } finally { measureRpc(name, performance.now()-start, ok); }
}

async function request(name, args) {
  if (REPLAY) {
    const d = await REPLAY.rpc(name, args);
    if (d && d.ok === false) throw new ApiError(d.error, d);
    return d;
  }
  let res;
  try { res = await sb.rpc(name, args); } catch (e) { throw new ApiError("network"); }
  if (res.error) {
    const code = codeFromMessage(res.error.message);
    if (code === "not_authenticated" || code === "account_disabled" || code === "no_profile") window.dispatchEvent(new CustomEvent("lb:auth-lost", { detail: code }));
    throw new ApiError(code === "unknown" && res.status === 0 ? "network" : code);
  }
  if (res.data && res.data.ok === false) throw new ApiError(res.data.error, res.data);
  return res.data;
}

export async function login(username, password) {
  let r;
  try {
    r = await fetch(`${SUPABASE_URL}/functions/v1/v2-login`, {
      method: "POST", headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY },
      body: JSON.stringify({ username, password }),
    });
  } catch { throw new ApiError("network"); }
  let d = {};
  try { d = await r.json(); } catch { /* ignore */ }
  if (!r.ok) throw new ApiError(d.error || "invalid_credentials");
  const { error } = await sb.auth.setSession({ access_token: d.access_token, refresh_token: d.refresh_token });
  if (error) throw new ApiError("service_unavailable");
}

export async function logout(scope = "local") {
  try { await sb.auth.signOut({ scope }); } catch { /* ignore */ }
}

export async function admin(action, body = {}) {
  const { data, error } = await sb.functions.invoke("v2-admin", { body: { action, ...body } });
  if (error) {
    let code = "unknown";
    try { code = (await error.context.json()).error || code; } catch { /* ignore */ }
    throw new ApiError(code);
  }
  if (data && data.ok === false) throw new ApiError(data.error);
  return data;
}
