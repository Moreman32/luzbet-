import { rpc } from "../api.js?v=2.7.1";
import { actionButton, clear, dt, fmt, h, toast } from "../ui.js?v=2.7.1";
import { avatarWithFrame, nameplate } from "../cosmetics.js?v=2.7.1";
import { STATUS } from "../shop-logic.mjs?v=2.7.1";

const localInput = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(+d - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const isoDate = (input) => input.value ? new Date(input.value).toISOString() : null;

export async function renderShopAdmin(root) {
  const section = h("div", { class: "stack shop-admin" });
  const list = h("div", { class: "stack" });
  const picker = h("select", { id: "shop-status-filter", class: "input" },
    h("option", { value: "" }, "Все статусы"),
    Object.entries(STATUS).map(([v, label]) => h("option", { value: v }, v === "refunded" ? "Снят с возвратом" : label)));
  const catalog = h("div", { class: "shop-admin-items" });
  const report = h("section", { class: "card stack" });
  clear(root, section);
  section.append(h("section", { class: "card stack" }, h("h2", {}, "Эфирные заказы"),
    h("label", { for: "shop-status-filter" }, "Статус"), picker, list),
  report, h("section", { class: "card stack" }, h("h2", {}, "Каталог"),
    h("p", { class: "muted" }, "Даты указаны в часовом поясе этого устройства."), catalog));

  let items = [];
  let loadId = 0;
  async function loadOrders() {
    const id = ++loadId;
    const orders = await rpc("rpc_admin_shop_orders", { p_status: picker.value || null });
    if (id !== loadId) return;
    clear(list, orders.length ? orders.map(orderRow) : h("p", { class: "muted" }, "Нет заказов."));
  }
  async function loadItems() {
    const data = await rpc("rpc_admin_shop_items");
    items = data.items;
    const names = new Map(items.map((i) => [i.id, i.title]));
    clear(catalog, items.map(itemForm));
    clear(report, h("h2", {}, "Статистика магазина"), h("p", {}, "Возвращено за всё время ", h("b", {}, fmt(data.refunded), " ЛК")),
      h("div", { class: "table-wrap" }, h("table", { class: "table" },
        h("thead", {}, h("tr", {}, ["День · Кипр","Выручка","Возвраты","Чистая выручка"].map((x) => h("th", { scope: "col" }, x)))),
        h("tbody", {}, data.daily.map((d) => h("tr", {}, [d.day, fmt(d.gross), fmt(d.refunds), fmt(d.gross - d.refunds)]
          .map((x) => h("td", {}, x))))))),
      h("h3", {}, "Популярные товары"),
      data.top.length ? h("ol", {}, data.top.map((p) => h("li", {}, (names.get(p.item) || p.item) + " · " + fmt(p.sales))))
        : h("p", { class: "muted" }, "Продаж ещё нет."));
  }

  function orderRow(o) {
    const author = { id: o.user_id, name: o.author, username: o.author_username };
    const target = { id: o.target_user, name: o.target, username: o.target_username };
    const refund = h("input", { type: "checkbox" });
    const text = items.find((i) => i.id === o.item_id)?.meta?.options?.find((x) => x.id === o.payload)?.label || o.payload;
    const remove = actionButton("Снять заказ", async () => {
      try {
        await rpc("rpc_admin_shop_remove", { p_order: o.id, p_refund: refund.checked });
        toast(refund.checked ? "Заказ снят с возвратом." : "Заказ снят.", "ok");
        await loadItems();
        await loadOrders();
      } catch (e) { toast(e.message, "error"); }
    }, { class: "btn danger" });
    return h("article", { class: "card tight stack" }, h("div", { class: "row wrap" },
      h("h3", {}, o.title), h("span", { class: "shop-status" }, STATUS[o.status] || o.status,
        o.refund_tx_id ? " · деньги вернулись" : ""), h("small", { class: "muted" }, dt(o.created_at), " · ", fmt(o.price), " ЛК")),
      h("div", { class: "row wrap" }, avatarWithFrame(author, "sm"), nameplate(author),
        o.target && [" → ", avatarWithFrame(target, "sm"), nameplate(target)]),
      text && h("p", { class: "shop-tv-preview" }, text),
      ["queued","airing"].includes(o.status) && h("div", { class: "row wrap" },
        h("label", { class: "row" }, refund, "Вернуть ", fmt(o.price), " ЛК"), remove));
  }

  function itemForm(item) {
    const price = h("input", { type: "number", min: 1, max: 1e12, step: 1, required: true, class: "input", value: item.price });
    const on = h("input", { type: "checkbox", checked: item.enabled });
    const from = h("input", { type: "datetime-local", class: "input", value: localInput(item.available_from) });
    const until = h("input", { type: "datetime-local", class: "input", value: localInput(item.available_until) });
    const save = actionButton("Сохранить", async () => {
      if (![price, from, until].every((field) => field.reportValidity())) return;
      try {
        await rpc("rpc_admin_shop_item_save", { p_item: item.id, p_price: Number(price.value), p_enabled: on.checked,
          p_from: isoDate(from), p_until: isoDate(until) });
        toast("Товар обновлён.", "ok");
      } catch (e) { toast(e.message, "error"); }
    }, { class: "btn" });
    return h("article", { class: "card tight stack" }, h("b", {}, item.title), h("label", {}, "Цена, ЛК", price),
      h("label", { class: "row" }, on, "В продаже"), h("label", {}, "Начало продаж", from),
      h("label", {}, "Конец продаж", until), save);
  }
  picker.onchange = () => loadOrders().catch((e) => toast(e.message, "error"));
  await loadItems();
  await loadOrders();
}
