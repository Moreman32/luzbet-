import { rpc, sb } from "../api.js?v=2.7.8";
import { actionButton, dt, fmt, h, newKey, toast } from "../ui.js?v=2.7.8";
import { profileCosmetics, rememberCosmetics } from "../cosmetics.js?v=2.7.8";
import { equipAction, KINDS, payloadText, STATUS, tierOf, TIER_LABELS, animOf } from "../shop-logic.mjs?v=2.7.8";

const serviceNotes = {
  "svc-shoutout": "Если заказ не выйдет за два эфирных часа, ЛК вернутся.",
  "svc-ticker": "Бегущая строка появится в ближайшее эфирное окно.",
  "svc-gag": "Ведущий покажет выбранный гэг в паузе.",
  "svc-studio": "Выбранная студия появится в следующем выпуске анекдотов.",
  "svc-portrait": "Если угол занят, портрет дождётся своей очереди.",
  "svc-joke-topic": "Следующий выпуск откроется анекдотом на выбранную тему.",
  "svc-ai-joke": "Нейросеть сочинит анекдот за несколько секунд, и он сразу прервёт эфир на ТВ. Не получилось — ЛК вернутся.",
  "svc-sponsor": "Неделя начнётся в ближайшее эфирное окно. Если спонсор уже есть — вы следующий в очереди.",
  "svc-signature-gag": "30 дней, раз в день после 11:00 — ведущий показывает ваш гэг с подписью «по заказу».",
};
// Остаток: тираж косметики и дневной лимит услуг.
function stockTag(item) {
  if (item.kind !== "service" && item.stock != null && item.meta?.stock_total)
    return item.stock > 0 ? "Осталось " + fmt(item.stock) + " из " + fmt(item.meta.stock_total) : "Распродано";
  if (item.kind === "service" && item.stock != null && item.meta?.stock_total)
    return item.stock > 0 ? "Мест: " + fmt(item.stock) + " из " + fmt(item.meta.stock_total) : "Мест нет";
  if (item.left_today != null) return item.left_today > 0 ? "Сегодня осталось " + fmt(item.left_today) + " из " + fmt(item.meta.daily_limit) : "На сегодня всё — завтра снова";
  if (item.open_orders != null && item.meta?.max_open) return item.open_orders >= item.meta.max_open ? "Очередь занята" : item.open_orders ? "Сейчас идёт спонсор — вы будете следующим" : "Свободно";
  return null;
}
const soldOut = (item) => item.stock === 0 || item.left_today === 0 || (item.meta?.max_open && item.open_orders >= item.meta.max_open);

export async function mount(root, { app }) {
  if (app.me.shopAllowed === false) { app.go("lobby"); return; }
  const me = app.me;
  const container = h("div", { class: "container stack shop" });
  const tabs = h("nav", { class: "shop-tabs", "aria-label": "Разделы магазина" });
  const body = h("section", { class: "shop-grid", "aria-label": "Товары" });
  const balance = h("strong", { class: "num gold" });
  const orders = h("section", { class: "card shop-orders stack" });
  const gifts = h("section", { class: "card shop-orders stack" });
  let data, current = "frame", dialog, stale = false;
  const canBuy = me.status !== "disabled";

  container.append(h("section", { class: "shop-cover" },
    h("div", {}, h("p", { class: "shop-department" }, "Магазин конторы"), h("h1", {}, "Склад конторы"),
      h("p", {}, "Оформление профиля и заказы для LuzBet TV."),
      h("div", { class: "shop-wallet" }, "Ваш баланс ", balance, " ЛК"))),
  tabs, body, gifts, orders);
  root.append(container);

  async function refresh() {
    const next = await rpc("rpc_shop_catalog");
    if (stale) return;
    data = next;
    rememberCosmetics(me.id, data.equipped);
    app.setBalance(data.balance);
    balance.textContent = fmt(data.balance);
    render();
  }

  function render() {
    const activeTab = document.activeElement?.dataset.shopTab;
    tabs.replaceChildren(...Object.entries(KINDS).map(([id, label]) => h("button", {
      type: "button", class: ["btn", id === current && "on"], "aria-pressed": id === current,
      dataset: { shopTab: id }, onclick: () => { current = id; render(); },
    }, label)));
    if (activeTab) tabs.querySelector(`[data-shop-tab="${activeTab}"]`)?.focus();
    const listed = data.items.filter((item) => item.kind === current);
    body.replaceChildren(...(listed.length ? listed.map(product) : [h("p", {}, "Полка пока пуста.")]));
    gifts.hidden = !data.gifts?.length;
    gifts.replaceChildren(h("h2", {}, "Подарки"),
      ...(data.gifts || []).map((g) => h("p", {}, h("b", {}, g.title), " · от ", g.sender, " · ", dt(g.bought_at))));
    orders.replaceChildren(h("h2", {}, "Мои заказы"), data.orders.length
      ? h("ul", { class: "shop-order-list" }, data.orders.map((o) => h("li", {},
        h("div", {}, h("b", {}, o.title), h("small", {}, dt(o.created_at)),
          o.target && h("p", {}, "Для ", o.target),
          o.payload && h("p", {}, orderPayload(o))),
        h("span", { class: "shop-status" }, STATUS[o.status] || o.status, o.refund_tx_id ? " · деньги вернулись" : ""))))
      : h("p", { class: "muted" }, "Здесь появятся ваши эфирные заказы."));
  }

  function orderPayload(o) {
    return data.items.find((i) => i.id === o.item_id)?.meta?.options?.find((x) => x.id === o.payload)?.label || o.payload;
  }

  function product(item) {
    const { id, kind, title, description, price } = item;
    const wear = equipAction(item, data.equipped);
    const days = item.available_until && Math.max(0, Math.ceil((Date.parse(item.available_until) - Date.now()) / 864e5));
    const show = kind === "service"
      ? h("div", { class: "shop-service-preview", "aria-hidden": "true" },
        h("span", {}, ({ "svc-shoutout":"◉","svc-ticker":"≋","svc-gag":"▶","svc-studio":"▣","svc-portrait":"◎","svc-joke-topic":"✦","svc-ai-joke":"🤖","svc-sponsor":"★","svc-signature-gag":"♛" })[id]))
      : profileCosmetics({ ...me, cosmetics: { ...data.equipped, [kind]: item } });
    const left = stockTag(item), gone = soldOut(item) && !item.owned;
    return h("article", { class: ["shop-product", item.meta?.elite && "elite", animOf(item) && "mythic", gone && "sold-out"] }, show, h("div", { class: "shop-product-info" },
      h("div", { class: "shop-product-heading" }, h("h2", {}, title), h("strong", { class: "num gold" }, fmt(price), " ЛК")),
      h("p", {}, description),
      h("div", { class: "shop-tags" }, animOf(item) ? h("span", { class: "mythic-tag" }, "✨ Мифический · анимация")
          : item.meta?.elite ? h("span", { class: "elite-tag" }, "Элита")
          : kind !== "service" && h("span", { class: "tier-tag", "data-tier": tierOf(item) }, TIER_LABELS[tierOf(item)]),
        item.owned && h("span", {}, "Куплено"),
        left && !item.owned && h("span", { class: gone ? "out" : null }, left),
        wear?.id === null && h("span", {}, "Надето"),
        days > 0 && h("span", {}, "До конца продажи: ", fmt(days), " дн."),
        !item.on_sale && item.stock !== 0 && h("span", {}, "Снято с продажи")),
      h("div", { class: "row wrap shop-product-actions" },
        wear && actionButton(wear.label, async (event) => {
          try {
            const index = [...body.children].indexOf(event.target.closest("article"));
            const result = await rpc("rpc_shop_equip", { p_kind: kind, p_item: wear.id });
            data.equipped = result.equipped;
            rememberCosmetics(me.id, result.equipped);
            render();
            body.children[index]?.querySelector("button")?.focus();
          } catch (e) { toast(e.message, "error"); }
        }, { class: "btn primary" }),
        canBuy && item.on_sale && !item.owned && !gone && h("button", { class: "btn primary", type: "button", onclick: () => buy(item) }, "Купить"),
        canBuy && item.on_sale && kind !== "service" && !gone && h("button", { class: "btn", type: "button", onclick: () => buy(item, true) }, "Подарить"))));
  }

  function buy(item, gift = false) {
    const origin = document.activeElement;
    const key = newKey("shop");
    const needsPerson = gift || item.id === "svc-shoutout";
    const people = h("select", { id: "shop-recipient", class: "input" },
      h("option", { value: "" }, "Выберите коллегу"),
      data.players.map((p) => h("option", { value: p.id }, p.name + " · @" + p.username)));
    const limit = item.meta?.max_chars;
    const ai = item.id === "svc-ai-joke";
    const input = h("textarea", { id: "shop-message", rows: 2, class: "input", autocomplete: "off",
      placeholder: ai ? "Например: DBA уходит в отпуск, а реплика остаётся" : "Текст для эфира", "aria-describedby": "shop-count" });
    const count = h("small", { id: "shop-count", class: "muted" });
    const screen = h("div", { class: "shop-tv-preview" });
    const options = item.meta?.options;
    const choice = options && h("select", { id: "shop-variant", class: "input" }, h("option", { value: "" }, "Выберите вариант"),
      options.map((o) => h("option", { value: o.id }, o.label)));
    const after = data.balance - item.price;
    const issue = h("p", { class: "shop-error", role: "alert" });
    const cancel = h("button", { class: "btn", type: "button", onclick: () => dialog.close() }, "Отмена");
    let busy = false;
    const submit = h("button", { class: "btn primary", type: "submit" }, gift ? "Подарить" : "Подтвердить");
    const form = h("form", { class: "stack" },
      h("h2", { id: "shop-dialog-title" }, gift ? "Подарить товар" : "Подтвердить покупку"),
      h("p", {}, item.title, " · ", h("strong", { class: "gold" }, fmt(item.price), " ЛК")),
      h("p", {}, "Баланс после покупки ", h("b", {}, fmt(after), " ЛК")),
      after < 0 && h("p", { class: "shop-error" }, "Недостаточно ЛК."),
      needsPerson && h("div", { class: "field" }, h("label", { for: "shop-recipient" }, gift ? "Кому подарить" : "Кому передать привет"), people),
      limit && h("div", { class: "field" }, h("label", { for: "shop-message" }, ai ? "Тема анекдота" : "Текст для эфира"), input, count, screen),
      choice && h("div", { class: "field" }, h("label", { for: "shop-variant" }, "Вариант"), choice),
      serviceNotes[item.id] && h("p", { class: "muted" }, serviceNotes[item.id]),
      issue, h("div", { class: "row wrap" }, submit, cancel));
    const update = () => {
      const parsed = payloadText(input.value, limit);
      const target = data.players.find((p) => p.id === people.value);
      if (limit) {
        count.textContent = parsed.length + " / " + limit;
        screen.replaceChildren(h("b", {}, ai ? "🤖 АНЕКДОТ ОТ НЕЙРОСЕТИ" : item.id === "svc-ticker" ? "БЕГУЩАЯ СТРОКА" : "ПРИВЕТ В ЭФИР"),
          h("p", {}, ai ? "Тема: " + (parsed.value || "…") : parsed.value || "Ваш текст появится здесь"),
          h("small", {}, ai ? "По заказу: " + me.displayName : item.id === "svc-ticker" ? "Заказ: " + me.displayName : `От ${me.displayName} → ${target?.name || "Коллеге"}`));
      }
      submit.disabled = busy || after < 0 || (needsPerson && !target) || (limit && !parsed.valid) || (choice && !choice.value);
    };
    form.addEventListener("input", update);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (submit.disabled) return;
      busy = true;
      update();
      issue.textContent = "";
      try {
        const result = await rpc("rpc_shop_buy", { p_item: item.id, p_key: key, p_target: needsPerson ? people.value : null,
          p_payload: limit ? payloadText(input.value, limit).value : choice?.value || null });
        app.setBalance(result.balance);
        if (ai && result.order) { await aiJoke(result.order); return; }
        dialog.close();
        toast(gift ? "Подарок отправлен." : item.kind === "service" ? "Заказ принят." : "Покупка оформлена.", "ok");
        await refresh().catch((e) => toast(e.message, "error"));
        if (!document.activeElement?.closest(".shop")) tabs.querySelector(".on")?.focus();
      } catch (e) {
        issue.textContent = e.message;
        busy = false;
        update();
      }
    });
    // Нейросеть сочиняет прямо в окне покупки: игрок видит текст раньше, чем он выйдет на ТВ.
    async function aiJoke(order) {
      const done = h("button", { class: "btn primary", type: "button", onclick: () => dialog.close() }, "Готово");
      const box = h("div", { class: "shop-ai-result", role: "status" }, h("p", { class: "shop-ai-wait" }, "🤖 Нейросеть сочиняет анекдот…"));
      form.replaceChildren(h("h2", { id: "shop-dialog-title" }, "Анекдот от нейросети"), box);
      let r = null;
      try {
        const { data } = await sb.functions.invoke("shop-ai-joke", { body: { order } });
        r = data;
      } catch { r = null; }
      if (r?.ok && r.text) box.replaceChildren(h("blockquote", { class: "shop-ai-joke" }, r.text),
        h("p", { class: "muted" }, "📺 Сейчас выйдет в эфир на ТВ с подписью «по заказу: " + me.displayName + "»."));
      else if (r?.refunded) box.replaceChildren(h("p", { class: "shop-error" }, "Нейросеть не справилась с темой. ЛК вернулись на баланс."));
      else box.replaceChildren(h("p", { class: "muted" }, "Нейросеть задерживается. Анекдот выйдет в эфир, когда будет готов, а если не получится — ЛК вернутся в течение трёх минут."));
      form.append(h("div", { class: "row wrap" }, done));
      done.focus();
      await refresh().catch(() => {});
    }
    dialog = h("dialog", { class: "shop-dialog card", "aria-labelledby": "shop-dialog-title" }, form);
    const activeDialog = dialog;
    activeDialog.addEventListener("close", () => { activeDialog.remove(); if (origin?.isConnected) origin.focus(); });
    container.append(activeDialog);
    activeDialog.showModal();
    update();
    (needsPerson ? people : limit ? input : choice || cancel).focus();
  }

  await refresh();
  return () => { stale = true; if (dialog?.open) dialog.close(); };
}
