export const STATUS = {
  queued: "В очереди", airing: "В эфире", aired: "Вышел",
  removed: "Снят админом", refunded: "Снят админом", expired: "Истёк",
};
export const KINDS = { frame: "Рамки", badge: "Значки", title: "Титулы", background: "Фоны", service: "Эфир" };
export function payloadText(raw, limit) {
  const value = String(raw ?? "").replace(/^[ \u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]+|[ \u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]+$/gu, "");
  const length = Array.from(value).length;
  return { value, length, valid: length > 0 && length <= limit && !/[\p{Cc}\u2028\u2029]/u.test(raw ?? "") };
}
export function equipAction(item, equipped) {
  if (!item.owned || !Object.hasOwn(KINDS, item.kind) || item.kind === "service") return null;
  return equipped?.[item.kind]?.id === item.id ? { id: null, label: "Снять" } : { id: item.id, label: "Надеть" };
}
export const shopAsset = (path) => /^\/assets\/shop\/[a-z0-9-]+\.webp$/.test(path || "") ? path : null;
export function shopAwardLine(e, office) {
  const who = office && e.author?.name ? e.author.name : "Кто-то из игроков";
  const recipient = office && e.recipient?.name ? `коллеге «${e.recipient.name}»` : "коллеге";
  const nouns = { frame: "рамку", badge: "значок", title: "титул", background: "фон", service: "услугу" };
  const item = (nouns[e.item_kind] || "товар") + " «" + e.title + "»";
  return e.kind === "gift"
    ? { icon: "🎁", text: `${who} подарил(а) ${recipient} ${item}`, sum: "" }
    : { icon: "🛒", text: `${who} купил(а) ${item}`, sum: "" };
}
export function shopTickerLines(orders, office) {
  if (!office || !Array.isArray(orders)) return [];
  return orders.filter((o) => typeof o?.payload === "string")
    .map((o) => `${o.payload} · заказ: ${o.author?.name || "Коллега"}`);
}
