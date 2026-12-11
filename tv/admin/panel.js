// LuzBet TV — простой пульт: вкл/выкл, выпуск сейчас, тест Breaking, нейросеть, тест генерации, мини-настройки.
import { sb, rpc, login } from "../../assets/js/api.js?v=2.3.8";
import { h, clear } from "../../assets/js/ui.js?v=2.3.8";
import { mfaCard } from "../../assets/js/views/mfa.js?v=2.3.8";
import { SUPABASE_URL, SUPABASE_KEY } from "../../assets/js/config.js?v=2.3.8";

const root = document.getElementById("root");
const ERR = {
  traits_too_long: "Черты — не длиннее 300 символов.",
  password_too_short: "Пароль телевизора — минимум 6 символов.",
  mfa_required: "Подтвердите второй фактор.",
  forbidden: "Нужна роль администратора LuzBet.",
  unauthorized: "Сессия истекла — войдите снова.",
  breaking_active: "Breaking уже идёт в эфире.",
  no_rounds: "Нет завершённых раундов для теста.",
};
const DAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
let st = null, models = null, timer = 0;

async function api(action, payload = {}) {
  const { data } = await sb.auth.getSession();
  if (!data.session) throw Object.assign(Error(ERR.unauthorized), { code: "unauthorized" });
  const r = await fetch(SUPABASE_URL + "/functions/v1/tv-show", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + data.session.access_token, apikey: SUPABASE_KEY },
    body: JSON.stringify({ action, payload }),
    cache: "no-store",
    signal: AbortSignal.timeout(90000),
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(Error(ERR[body.error] || body.error || "Сервер недоступен"), { code: body.error });
  return body;
}

async function start() {
  try {
    const { data } = await sb.auth.getSession();
    if (!data.session) return loginForm();
    await rpc("rpc_admin_whoami");
    st = await api("status");
    render();
    clearInterval(timer);
    let refreshing = false;
    timer = setInterval(async () => {
      if (refreshing || document.hidden || document.querySelector(".p-busy")) return;
      refreshing = true;
      const previous = st;
      try {
        const fresh = await api("status");
        if (previous !== st || document.querySelector(".p-busy")) return;
        st = { ...fresh };
        renderLive();
      } catch {}
      finally { refreshing = false; }
    }, 15000);
  } catch (e) {
    if (e.code === "mfa_required") clear(root, h("main", { class: "p-login" }, h("h1", {}, "Подтвердите вход"), await mfaCard(() => void start())));
    else loginForm(e.message);
  }
}

function loginForm(msg = "") {
  const user = h("input", { class: "input", autocomplete: "username" });
  const pass = h("input", { class: "input", type: "password", autocomplete: "current-password" });
  const err = h("p", { class: "p-error" }, msg);
  clear(root, h("main", { class: "p-login" },
    h("div", { class: "p-eyebrow" }, "LUZBET TV · ПУЛЬТ"),
    h("h1", {}, "Вход для ведущего редактора"),
    h("form", { class: "p-form", onsubmit: async (e) => {
      e.preventDefault();
      err.textContent = "";
      try { await login(user.value, pass.value); pass.value = ""; await start(); } catch (x) { err.textContent = x.message; }
    } }, label("Логин LuzBet", user), label("Пароль", pass), err, h("button", { class: "btn primary", type: "submit" }, "Войти"))));
}

const label = (t, el, hint) => h("label", { class: "p-field" }, h("span", {}, t), el, hint ? h("small", {}, hint) : null);
const fmtTime = (iso) => (iso ? new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Nicosia", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)) : "—");
const usd = (n) => "$" + (Number(n) || 0).toFixed(Number(n) < 0.1 ? 4 : 2);

async function act(btn, fn, okText) {
  const note = document.getElementById("p-note");
  btn.classList.add("p-busy");
  btn.disabled = true;
  note.className = "p-note";
  note.textContent = "Выполняем…";
  try {
    const r = await fn();
    if (r?.settings) st = r;
    note.textContent = okText || "Готово.";
    note.classList.add("ok");
    render();
  } catch (e) {
    note.textContent = e.message;
    note.classList.add("bad");
  } finally {
    btn.classList.remove("p-busy");
    btn.disabled = false;
  }
}

function liveBlock() {
  const c = st.channel, cur = c.current;
  const on = c.enabled && c.control === "running";
  const what = !on ? "Эфир выключен" : !cur ? "Подключение…" : cur.kind === "news" ? "В эфире ведущий: «" + (cur.title || "") + "»"
    : cur.kind === "breaking" ? "Срочные новости: " + (cur.headline || "") : "Статистика до следующего выпуска";
  return h("div", { class: "p-live", id: "p-live" },
    h("span", { class: "p-dot " + (on ? "on" : "off") }),
    h("b", {}, what),
    cur?.ends_at && on ? h("small", {}, " · до " + fmtTime(cur.ends_at)) : null,
    h("span", { class: "p-tv " + (c.tv_online || c.public_online ? "on" : "off") }, c.tv_online || c.public_online ? "Телевизор на связи" : "Телевизор не подключён"));
}
function renderLive() {
  const old = document.getElementById("p-live");
  if (old) old.replaceWith(liveBlock());
}

function render() {
  const s = st.settings, c = st.channel;
  const on = c.enabled && c.control === "running";

  // ── Эфир
  const power = h("button", { class: "btn " + (on ? "" : "primary") + " p-big", onclick: (e) => act(e.currentTarget, () => api("power", { on: !on }), on ? "Эфир выключен." : "Эфир включён.") }, on ? "Выключить эфир" : "Включить эфир");
  const now = h("button", { class: "btn primary", onclick: (e) => act(e.currentTarget, () => api("show_now"), "Ведущий выходит в эфир (до 10 секунд).") }, "Показать выпуск сейчас");
  const brk = h("button", { class: "btn", onclick: (e) => act(e.currentTarget, () => api("breaking_test"), "Тестовый Breaking на 90 секунд.") }, "Тест Breaking");
  const air = h("section", { class: "p-card" },
    h("h2", {}, "Эфир"), liveBlock(),
    h("div", { class: "p-row" }, power, now, brk),
    h("p", { class: "p-hint" }, "Ведущий выходит каждый час в рабочее время, сам. Между выпусками — статистика. Телевизор: ",
      h("a", { href: "/tv/?office=private", target: "_blank" }, "luzbet.lol/tv/?office=private"),
      " (с именами в Breaking) или ", h("a", { href: "/tv/", target: "_blank" }, "/tv/"), " (без имён)."));

  // ── Нейросеть
  const search = h("input", { class: "input", placeholder: "Поиск модели: deepseek, gemini, claude, gpt…", list: "p-models" });
  const list = h("datalist", { id: "p-models" });
  const fillModels = () => {
    if (!models) return;
    const q = search.value.toLowerCase();
    clear(list, models.filter((m) => !q || m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q)).slice(0, 60)
      .map((m) => h("option", { value: m.id }, m.name + " · $" + m.input_price + " / $" + m.output_price)));
  };
  search.addEventListener("focus", async () => {
    if (!models) try { models = (await api("models")).models; fillModels(); } catch {}
  });
  search.addEventListener("input", fillModels);
  const pick = h("button", { class: "btn", onclick: (e) => act(e.currentTarget, async () => {
    if (!models) models = (await api("models")).models;
    const m = models.find((x) => x.id === search.value.trim());
    if (!m) throw Error("Выберите модель из списка.");
    return api("save", { model: m.id, model_name: m.name, input_price: m.input_price, output_price: m.output_price });
  }, "Модель выбрана.") }, "Выбрать");
  const auto = h("input", { type: "checkbox", checked: s.auto_generate });
  const budget = h("input", { class: "input p-num", type: "number", min: 0, max: 20, step: 0.1, value: s.daily_budget });
  const result = h("div", { class: "p-result" });
  const test = h("button", { class: "btn primary", onclick: (e) => act(e.currentTarget, async () => {
    clear(result, h("p", { class: "p-hint" }, "Нейросеть пишет шутку…"));
    const r = await api("test");
    const j = r.result?.joke;
    clear(result, r.result?.ok
      ? h("div", { class: "p-joke" }, h("small", {}, "«" + j.show_title + "» · одобрено и поставлено в очередь"), h("b", {}, j.headline), ...j.parts.map((p, i) => h("p", {}, h("i", {}, i + 1 + "."), " " + p)))
      : h("p", { class: "p-error" }, "Не прошла проверку: " + (r.result?.error || "ошибка")));
    return r.status;
  }, "Тест выполнен.") }, "Тест: сгенерировать шутку");
  const ai = h("section", { class: "p-card" },
    h("h2", {}, "Нейросеть"),
    h("p", { class: "p-model" }, h("span", {}, "Сейчас: "), h("b", {}, s.model_name), h("small", {}, " · " + s.model + " · $" + s.input_price + " / $" + s.output_price + " за 1 млн токенов")),
    h("div", { class: "p-row" }, search, list, pick),
    h("div", { class: "p-row" },
      h("label", { class: "p-check" }, auto, " Писать шутки автоматически"),
      label("Лимит в день, $", budget),
      h("span", { class: "p-hint" }, "Потрачено сегодня: " + usd(st.spent_today))),
    h("div", { class: "p-row" }, test, h("button", { class: "btn", onclick: (e) => act(e.currentTarget, () => api("save", { auto_generate: auto.checked, daily_budget: Number(budget.value) }), "Сохранено.") }, "Сохранить")),
    result);

  // ── Мини-настройки
  const from = h("input", { class: "input p-num", type: "number", min: 0, max: 23, value: s.starts });
  const to = h("input", { class: "input p-num", type: "number", min: 0, max: 23, value: s.ends });
  const days = DAYS.map((d, i) => h("label", { class: "p-day" }, h("input", { type: "checkbox", value: i + 1, checked: s.weekdays.includes(i + 1) }), d));
  const bEn = h("input", { type: "checkbox", checked: s.breaking_enabled });
  const bMin = h("input", { class: "input p-num", type: "number", min: 100, step: 100, value: s.breaking_min });
  const names = h("input", { type: "checkbox", checked: s.show_names });
  const style = h("textarea", { class: "input", rows: 2, maxlength: 500, placeholder: "Например: больше про репликацию и пятничные релизы, меньше про кофе" }, s.style);
  const autoShow = h("input", { type: "checkbox", checked: s.auto_show });
  const tvPass = h("input", { class: "input", type: "text", minlength: 6, maxlength: 100, placeholder: s.tv_password_set ? "Пароль задан — введите новый, чтобы сменить" : "Придумайте пароль телевизора", autocomplete: "off" });
  const setPass = h("button", { class: "btn", onclick: (e) => act(e.currentTarget, async () => { const r = await api("tv_password", { password: tvPass.value }); tvPass.value = ""; return r; }, "Пароль телевизора обновлён.") }, "Сменить пароль ТВ");
  const save = h("button", { class: "btn primary", onclick: (e) => act(e.currentTarget, () => api("save", {
    starts: Number(from.value), ends: Number(to.value), weekdays: days.map((d) => d.querySelector("input")).filter((x) => x.checked).map((x) => Number(x.value)),
    breaking_enabled: bEn.checked, breaking_min: Number(bMin.value), show_names: names.checked, style: style.value, auto_show: autoShow.checked,
  }), "Настройки сохранены.") }, "Сохранить");
  const cfg = h("section", { class: "p-card" },
    h("h2", {}, "Настройки"),
    h("div", { class: "p-row" }, h("label", { class: "p-check" }, autoShow, " Ведущий каждый час"), label("с", from), label("до (последний выпуск)", to), h("div", { class: "p-days" }, days)),
    h("div", { class: "p-row" }, h("label", { class: "p-check" }, bEn, " Breaking News"), label("от, ЛК", bMin, "|выплата − ставка| за раунд"), h("label", { class: "p-check" }, names, " Имена игроков (только /tv/?office=private)")),
    label("Пожелание к юмору", style),
    h("div", { class: "p-row" }, save),
    h("div", { class: "p-row" }, label("Пароль телевизора (вход на /tv/?office=private)", tvPass), setPass));

  // ── Шутки
  const KINDS = { anekdot: "анекдот", office: "нелепость", colleague: "про коллегу", library: "из библиотеки" };
  const rateBtn = (j, v, label) => h("button", { class: "btn sm" + (j.rating === v ? " primary" : ""), title: v > 0 ? "Смешно — брать за образец" : "Не смешно — убрать и так не писать",
    onclick: (e) => act(e.currentTarget, async () => { await api("rate", { id: j.id, rating: j.rating === v ? 0 : v }); return api("status"); }, v > 0 ? "Запомнили как образец." : "Учтём.") }, label);
  const jokes = h("section", { class: "p-card" },
    h("h2", {}, "Шутки"),
    h("p", { class: "p-hint" }, "В очереди от нейросети: " + st.stock.ai + ". 👍 — шутка станет образцом для следующих, 👎 — уберётся из очереди и так писать не будут."),
    h("div", { class: "p-jokes" }, st.jokes.map((j) => h("div", { class: "p-joke " + j.status },
      h("small", {}, (j.status === "ready" ? "В очереди" : "Показана " + fmtTime(j.aired_at)) + " · «" + j.show_title + "» · " + (KINDS[j.kind] || "")),
      h("b", {}, j.headline),
      ...j.parts.map((p, i) => h("p", {}, h("i", {}, i + 1 + "."), " " + p)),
      j.source === "ai" ? h("div", { class: "p-row" }, rateBtn(j, 1, "👍"), rateBtn(j, -1, "👎")) : null))),
    st.log.some((l) => !l.ok) ? h("details", {}, h("summary", {}, "Последние отказы автопроверки"),
      st.log.filter((l) => !l.ok).map((l) => h("p", { class: "p-hint" }, fmtTime(l.at) + " — " + l.error))) : null);

  // ── Ребята
  const peopleBox = h("div", { class: "p-people" }, h("p", { class: "p-hint" }, "Загружаем список…"));
  const people = h("section", { class: "p-card wide" },
    h("h2", {}, "Ребята"),
    h("p", { class: "p-hint" }, "Нейросеть шутит только про отмеченных и только про их черты (1–2 безобидные вещи, на которые человек сам согласен). Один человек — не чаще раза в сутки. Внешность, здоровье, семья и проигрыши — никогда."),
    peopleBox);
  void api("people").then(({ people: list }) => clear(peopleBox, list.map((pp) => {
    const on = h("input", { type: "checkbox", checked: pp.enabled });
    const traits = h("input", { class: "input", maxlength: 300, value: pp.traits, placeholder: "Например: вечно чинит репликацию в пятницу; не верит индексам" });
    const save = h("button", { class: "btn sm", onclick: (e) => act(e.currentTarget, async () => {
      if (on.checked && traits.value.trim().length < 3) throw Error("Для " + pp.name + " опишите черты, иначе шутить не о чем.");
      await api("person_save", { id: pp.id, enabled: on.checked, traits: traits.value });
    }, "Сохранено: " + pp.name) }, "Сохранить");
    return h("div", { class: "p-person" }, h("label", { class: "p-check" }, on, " " + pp.name), traits, save);
  }))).catch((e) => clear(peopleBox, h("p", { class: "p-error" }, e.message)));

  clear(root, h("main", { class: "p-main" },
    h("header", { class: "p-top" }, h("div", {}, h("div", { class: "p-eyebrow" }, "LUZBET TV"), h("h1", {}, "Пульт")),
      h("div", { class: "p-links" }, h("a", { href: "/tv/?office=private", target: "_blank" }, "Открыть эфир"), h("a", { href: "/#/admin" }, "Бэк-офис"),
        h("button", { class: "btn sm", onclick: () => void sb.auth.signOut({ scope: "local" }).then(() => loginForm()) }, "Выйти"))),
    h("p", { id: "p-note", class: "p-note" }),
    h("div", { class: "p-grid" }, air, ai, cfg, jokes, people)));
}

void start();
