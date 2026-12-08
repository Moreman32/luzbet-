import { rpc, logout, sb } from "../api.js?v=2.7.1";
import { h, clear, fmt, toast, actionButton } from "../ui.js?v=2.7.1";
import { soundSettings, sfx } from "../sound.js?v=2.7.1";
import { passwordChangeDialog } from "../app.js?v=2.7.1";
import { mfaCard, mfaStatus } from "./mfa.js?v=2.7.1";
import { sessionAwards } from "../memes.js?v=2.7.1";
import { achievementsCard } from "../achievements.js?v=2.7.1";
import { eggsCard } from "../eggs.js?v=2.7.1";
import { nyActive, mandarins, mandarinRank, mandarinPrize } from "../newyear.js?v=2.7.1";

import { profileCosmetics } from "../cosmetics.js?v=2.7.1";

const ROLE = { player: "Игрок", moderator: "Модератор", admin: "Администратор", owner: "Владелец" };

export async function mount(root, { app }) {
  await app.refreshMe();
  const me = app.me;
  const nameIn = h("input", { class: "input", value: me.displayName, maxlength: 32 });
  const snd = soundSettings.get();
  const awards=sessionAwards();
  const mute = h("input", { type: "checkbox", checked: snd.muted, id: "mute" });
  const vol = h("input", { type: "range", min: 0, max: 1, step: 0.05, value: snd.volume, "aria-label": "Громкость", style: { width: "100%" } });
  mute.addEventListener("change", () => { soundSettings.setMuted(mute.checked); if (!mute.checked) sfx.ui(); });
  vol.addEventListener("change", () => { soundSettings.setVolume(Number(vol.value)); sfx.win(); });

  const mfaBox = h("div");
  const st = await mfaStatus().catch(() => null);
  if (st && st.verified.length) {
    mfaBox.appendChild(h("div", { class: "card stack" }, h("div", { class: "eyebrow" }, "Двухфакторная защита"),
      h("p", {}, h("span", { class: "badge ok" }, "Включена"), " ", h("span", { class: "muted" }, st.current === "aal2" ? "Текущая сессия подтверждена." : "Текущая сессия ещё не подтверждена кодом."))));
  } else {
    mfaBox.appendChild(await mfaCard(() => app.route()));
  }

  root.append(h("div", { class: "container stack" },
    h("div", { class: "game-head" }, h("div", {}, h("div", { class: "eyebrow" }, ROLE[me.role] || me.role), h("h1", {}, me.displayName)),
      h("div", { class: "spacer" }), h("span", { class: "badge gold" }, "@" + me.username)),
    profileCosmetics(me),
    me.shopAllowed !== false && h("a", { class: "btn", href: "#/shop" }, "🛒 Магазин"),
    nyActive() ? yearCertificate(me) : null,
    achievementsCard(),
    eggsCard(),
    h("div", { class: "grid", style: { gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" } },
      h("div", { class: "card stack" },
        h("div", { class: "eyebrow" }, "Личное дело подозреваемого"),
        h("div",{class:"meme-sticker"},"КЛИЕНТ ДОБРОВОЛЬНО ПРИШЁЛ САМ"),
        h("div", { class: "field" }, h("label", {}, "Отображаемое имя"), nameIn),
        actionButton("Сохранить имя", async () => {
          try { const r = await rpc("rpc_set_display_name", { p_name: nameIn.value }); me.displayName = r.displayName; toast("Имя обновлено.", "ok"); }
          catch (e) { toast(e.message, "error"); }
        }),
        h("div", { class: "muted", style: { fontSize: "13px" } }, "Баланс: ", h("b", { class: "gold" }, fmt(me.balance) + " ЛК"))),
      h("div", { class: "card stack" },
        h("div", { class: "eyebrow" }, "Отдел паранойи и безопасности"),
        h("button", { class: "btn", type: "button", onclick: () => passwordChangeDialog() }, "Сменить пароль"),
        actionButton("Выйти", async () => { await logout("local"); }, { class: "btn" }),
        actionButton("Выйти на всех устройствах", async () => { await logout("global"); toast("Все сессии завершены."); }, { class: "btn danger" }),
        h("p", { class: "muted", style: { fontSize: "12px" } }, "«На всех устройствах» отзывает все refresh-токены. Уже выданный токен доступа истекает сам в течение часа.")),
      h("div", { class: "card stack" },
        h("div", { class: "eyebrow" }, "Управление звуками финансовых последствий"),
        h("label", { class: "row", for: "mute" }, mute, "Без звука"),
        h("div", { class: "field" }, h("label", {}, "Громкость"), vol),
        h("p", { class: "muted", style: { fontSize: "12px" } }, "Исходы всегда показываются текстом — звук только для атмосферы.")),
      mfaBox,
      h("div",{class:"card stack meme-dossier"},h("div",{class:"eyebrow"},"Личное дело • достижения сомнительной ценности"),h("h2",{},"Компромат этой сессии"),awards.length?h("div",{class:"shame-grid"},awards.map(a=>h("div",{class:"shame-badge"},h("span",{class:"shame-icon"},a.meta[0]),h("div",{},h("b",{},a.meta[1]),h("small",{},a.meta[2]),a.count>1?h("em",{},"×"+a.count):null)))):h("p",{class:"muted"},"Пока чисто. Подозрительно. Поиграйте ещё — отдел внутреннего расследования ждёт материал."),h("small",{class:"muted"},"Хранится только в текущей браузерной сессии. Бухгалтерия БД в этом позоре не участвует.")))));
}


// ---------- Справка по форме НГ-1: итоги года (только свои раунды, считаются в браузере) ----------
const NAMES = { roulette: "Рулетка", blackjack: "Блэкджек", businka_slots: "Слоты", crash: "Крэш", dice: "Кости", mines: "Мины", higher_lower: "Больше/Меньше", plinko: "Плинко", horse: "Скачки" };
const FAV = { roulette: "Верный солдат зеро", blackjack: "Человек, который берёт на 16", businka_slots: "Близкий друг автомата", crash: "Космонавт-любитель",
  dice: "Кубиковед-практик", mines: "Сапёр без лицензии", higher_lower: "Знаток карточной интуиции", plinko: "Повелитель шарика", horse: "Конезаводчик-теоретик" };
function verdictTitle(n, net) {
  if (!n) return "Сотрудник-призрак: ни одной ставки, ни одного компромата";
  if (net >= 3000) return "Гроза кассы. Бухгалтерия просит не приходить в 2027-м";
  if (net > 0) return "Рентабельный сотрудник года";
  if (net === 0) return "Мастер нулевого баланса";
  if (net <= -3000) return "Почётный донор кассы (табличка уже заказана)";
  return "Меценат конторы";
}
function yearCertificate(me) {
  const body = h("div", { class: "ng1-body" }, h("p", { class: "muted" }, "Бухгалтерия поднимает архивы за год…"));
  const card = h("section", { class: "card ng1" },
    h("div", { class: "ng1-head" },
      h("div", {}, h("small", {}, "Форма НГ-1 · утверждена приказом № 31-12"), h("h2", {}, "Справка об итогах 2026 года")),
      h("div", { class: "ng1-no num" }, "№ " + String(me.username || "").toUpperCase().slice(0, 6) + "-26")),
    h("p", { class: "ng1-intro" }, "Выдана сотруднику ", h("b", {}, me.displayName || me.username), " в том, что он(а) действительно провёл(а) 2026 год в конторе «ЛузБет» со следующими показателями:"),
    body);
  (async () => {
    const rows = [];
    for (let from = 0; from < 20000; from += 1000) {
      const { data, error } = await sb.from("casino_rounds").select("game_slug,bet_total,payout,created_at").eq("status", "finished")
        .gte("created_at", "2026-01-01").lt("created_at", "2027-01-01").order("created_at").range(from, from + 999);
      if (error) { clear(body, h("p", { class: "muted" }, "Архив временно недоступен. Бухгалтерия ушла резать оливье.")); return; }
      rows.push(...data);
      if (data.length < 1000) break;
    }
    const bet = rows.reduce((s, r) => s + Number(r.bet_total), 0), pay = rows.reduce((s, r) => s + Number(r.payout), 0), net = pay - bet;
    const byGame = {}, byDay = {};
    let best = null, worst = null;
    for (const r of rows) {
      byGame[r.game_slug] = (byGame[r.game_slug] || 0) + 1;
      const d = r.created_at.slice(0, 10); byDay[d] = (byDay[d] || 0) + 1;
      const n = Number(r.payout) - Number(r.bet_total);
      if (!best || n > best.n) best = { n, g: r.game_slug };
      if (!worst || n < worst.n) worst = { n, g: r.game_slug };
    }
    const fav = Object.entries(byGame).sort((a, b) => b[1] - a[1])[0];
    const day = Object.entries(byDay).sort((a, b) => b[1] - a[1])[0];
    const mc = mandarins().length, rank = mandarinRank(mc);
    const line = (k, v, cls = "") => h("div", { class: "ng1-row" }, h("span", {}, k), h("i", {}), h("b", { class: "num " + cls }, v));
    clear(body,
      h("div", { class: "ng1-rows" },
        line("Сыграно раундов", fmt(rows.length)),
        line("Поставлено", fmt(bet) + " ЛК"),
        line("Вернулось", fmt(pay) + " ЛК"),
        line("Итог года", (net > 0 ? "+" : net < 0 ? "−" : "") + fmt(Math.abs(net)) + " ЛК", net > 0 ? "win" : net < 0 ? "loss" : ""),
        best && best.n > 0 ? line("Лучший раунд", "+" + fmt(best.n) + " ЛК · " + NAMES[best.g], "win") : null,
        worst && worst.n < 0 ? line("Самый поучительный раунд", "−" + fmt(-worst.n) + " ЛК · " + NAMES[worst.g], "loss") : null,
        fav ? line("Любимая игра", NAMES[fav[0]] + " · " + fmt(fav[1]) + " раунд.") : null,
        day ? line("Самый азартный день", new Date(day[0]).toLocaleDateString("ru-RU", { day: "numeric", month: "long" }) + " · " + fmt(day[1]) + " раунд.") : null,
        line("Мандаринов найдено", mc + " из 12" + (rank ? " · " + rank : "")),
        mandarinPrize() ? line("Мандариновая премия", "+" + fmt(mandarinPrize().prize) + " ЛК · " + mandarinPrize().place + "-е место", "win") : null),
      h("div", { class: "ng1-verdict" },
        h("small", {}, "Решение комиссии"),
        h("b", {}, verdictTitle(rows.length, net) + (fav ? ". " + FAV[fav[0]] + "." : ""))),
      h("div", { class: "ng1-foot" },
        h("span", {}, "Справка выдана для предъявления по месту требования: родственникам за праздничным столом."),
        h("div", { class: "ny-stamp ng1-stamp", "aria-hidden": "true" }, h("span", {}, "УТВЕРЖДАЮ"), h("small", {}, "Д. МОРОЗ"))));
  })();
  return card;
}
