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
  const sum = Number(e.reward) > 0 ? "+" + fmtLK(e.reward) + " ЛК ведущему" : "";
  const quip = hostQuip(e.id);
  return e.kind === "gift"
    ? { icon: "🎁", text: `${who} подарил(а) ${recipient} ${item}. Ведущий: «${quip}»`, sum }
    : { icon: "🛒", text: `${who} купил(а) ${item}. Ведущий: «${quip}»`, sum };
}
// Реплика ведущего на покупку — стабильная для одной покупки (по id), разная для разных.
export const HOST_QUIPS = [
  "Спасибо, щедрая душа!", "Это на мою пенсию.", "Касса довольна, я тоже.", "Вот это я понимаю — инвестиция.",
  "Бухгалтерия, запишите: я богатею.", "Ещё пара таких — и я куплю себе галстук.", "Деньги не пахнут. Пахнут кофе.",
  "Отличный выбор. Особенно для меня.", "Чек не выдаём, улыбку — пожалуйста.", "Магазин работает, ведущий счастлив.",
];
export function hostQuip(id) {
  let h = 0;
  for (const ch of String(id ?? "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return HOST_QUIPS[h % HOST_QUIPS.length];
}
const fmtLK = (n) => Math.round(Number(n) || 0).toLocaleString("ru-RU").replace(/\u00a0/g, " ");
export function shopIncomeLine(host) {
  const today = Number(host?.shop_today) || 0;
  return today > 0 ? "💰 Касса магазина принесла ведущему " + fmtLK(today) + " ЛК за сегодня" : null;
}
export function shopTickerLines(orders, office) {
  if (!office || !Array.isArray(orders)) return [];
  return orders.filter((o) => typeof o?.payload === "string")
    .map((o) => `${o.payload} · заказ: ${o.author?.name || "Коллега"}`);
}

export const TIERS = ["common", "rare", "epic", "legend", "elite", "mythic"];
export const TIER_LABELS = { common: "Обычный", rare: "Редкий", epic: "Эпический", legend: "Легендарный", elite: "Элита", mythic: "Мифический" };
export function tierOf(item) {
  if (!item) return null;
  if (TIERS.includes(item.tier)) return item.tier;
  if (animOf(item)) return "mythic";
  const price = Number(item.price) || 0;
  if (item.meta?.elite) return "elite";
  return price >= 2000 ? "legend" : price >= 1000 ? "epic" : price >= 600 ? "rare" : "common";
}
export function topTier(cosmetics) {
  let best = -1;
  for (const k of ["frame", "badge", "title", "background"]) best = Math.max(best, TIERS.indexOf(tierOf(cosmetics?.[k])));
  return best < 0 ? null : TIERS[best];
}

// У каждого титула своя иконка и свой цвет; уровень редкости задаёт форму и силу эффекта.
export const TITLE_LOOKS = {
  "title-intern": ["🎓", "#9fb0c6"], "title-debtor": ["🧾", "#d09062"], "title-access": ["🔑", "#7cc4a8"],
  "title-coffee": ["☕", "#c08a5c"], "title-complaints": ["📢", "#e07a6c"], "title-replica": ["🔁", "#62b8e6"],
  "title-friday": ["🚀", "#f08a3c"], "title-backup": ["💾", "#5c9ff0"], "title-night": ["🌙", "#8a94f4"],
  "title-martingale": ["🎲", "#ee5f86"], "title-dealer": ["🃏", "#e5484d"], "title-senior": ["🎰", "#e8b83a"],
  "title-where": ["⚠️", "#f0cf3c"], "title-indexes": ["🌳", "#3fcf86"], "title-rollback": ["⏪", "#9a82f6"],
  "title-roulette": ["🎡", "#ff5a5a"], "title-accountant": ["📒", "#3cc8b4"], "title-1337": ["👾", "#39ff88"],
  "title-quiz": ["🧠", "#d06cf0"], "title-legend": ["🏆", "#ffc83d"], "title-oligarch": ["👑", "#f6d77a"],
  "title-anim-glitch": ["⚡", "#ff3df2"], "title-anim-matrix": ["⛓", "#22ff66"], "title-anim-fire": ["🔥", "#ff6a00"],
  "title-anim-rainbow": ["🌈", "#ff4f9a"], "title-anim-cosmos": ["🌌", "#9b7bff"],
};
export function titleLook(item) {
  const [icon, color] = TITLE_LOOKS[item?.id] || ["✦", "#c9b98a"];
  return { icon, color };
}
export function cosmeticHint(item, noun = "титул") {
  if (!item) return "";
  const tier = tierOf(item);
  const price = Number(item.price);
  const fem = { common: "обычная", rare: "редкая", epic: "эпическая", legend: "легендарная", elite: "элитная", mythic: "мифическая анимированная" };
  const adj = noun === "рамка" ? fem[tier] : tier === "elite" ? "элитный" : tier === "mythic" ? "мифический анимированный" : TIER_LABELS[tier].toLowerCase();
  return `${item.title} — ${adj} ${noun}` + (price > 0 ? ` · ${fmtLK(price)} ЛК` : "");
}

// Анимированная (мифическая) косметика рисуется CSS по ключу meta.anim.
const ANIMS = new Set(["glitch","matrix","fire","rainbow","cosmos","coin","heart","alarm","dice","diamond","neon","galaxy"]);
export function animOf(item) {
  const a = item?.anim ?? item?.meta?.anim;
  return ANIMS.has(a) ? a : null;
}
export const ANIM_BADGES = { coin: "🪙", heart: "💚", alarm: "🚨", dice: "🎲", diamond: "💎" };
