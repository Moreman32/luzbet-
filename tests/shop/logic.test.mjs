import test from "node:test";
import assert from "node:assert/strict";
import { equipAction, tierOf, topTier, titleLook, cosmeticHint, TITLE_LOOKS, payloadText, shopAsset, shopAwardLine, shopIncomeLine, shopTickerLines } from "../../assets/js/shop-logic.mjs";

test("equip only offers owned cosmetic items and toggles the equipped item", () => {
  const item = { id: "frame-gold", kind: "frame", owned: true };
  assert.deepEqual(equipAction(item, {}), { id: item.id, label: "Надеть" });
  assert.deepEqual(equipAction(item, { frame: item }), { id: null, label: "Снять" });
  assert.equal(equipAction({ ...item, owned: false }, {}), null);
  assert.equal(equipAction({ ...item, kind: "service" }, {}), null);
});
test("air text counts Unicode code points and preserves arbitrary literal text", () => {
  assert.deepEqual(payloadText("  <b>🚀</b>  ", 8), { value: "<b>🚀</b>", length: 8, valid: true });
  assert.equal(payloadText("🚀".repeat(80), 80).valid, true);
  assert.equal(payloadText("🚀".repeat(81), 80).valid, false);
  for (const value of ["", "  ", "строка\nвторая", "tab\t", "a\u007f", "a\u0085", "a\u2028", "a\u2029"]) {
    assert.equal(payloadText(value, 140).valid, false, JSON.stringify(value));
  }
});
test("orders render office names in the ticker and shop awards use gift and purchase wording", () => {
  const author = { name: "Паша" }, recipient = { name: "Катя" };
  const entry = { title: "Неон казино", item_kind: "frame", author, recipient };
  assert.match(shopAwardLine({ ...entry, kind: "gift" }, true).text, /Паша подарил\(а\) коллеге «Катя» рамку «Неон казино»/);
  const bought = shopAwardLine({ ...entry, id: "shop:1", kind: "shop", reward: 1000 }, true);
  assert.equal(bought.icon, "🛒");
  assert.match(bought.text, /^Паша купил\(а\) рамку «Неон казино»\. Ведущий: «.+»$/);
  assert.equal(bought.sum, "+1 000 ЛК ведущему");
  assert.equal(shopAwardLine({ ...entry, id: "shop:1", kind: "shop", reward: 1000 }, true).text, bought.text, "реплика стабильна для одной покупки");
  assert.equal(shopIncomeLine({ shop_today: 4200 }), "💰 Касса магазина принесла ведущему 4 200 ЛК за сегодня");
  assert.equal(shopIncomeLine({ shop_today: 0 }), null);
  assert.equal(shopAwardLine({ ...entry, kind: "gift" }, false).text.includes("Паша"), false);
  assert.deepEqual(shopTickerLines([{ payload: "<b>Привет</b>", author }], true), ["<b>Привет</b> · заказ: Паша"]);
  assert.deepEqual(shopTickerLines([{ payload: "Данные офиса", author }], false), []);
  assert.equal(shopAsset("https://example.com/frame.webp"), null);
});

test("tiers follow price and elite flag", () => {
  assert.equal(tierOf({ price: 300 }), "common");
  assert.equal(tierOf({ price: 600 }), "rare");
  assert.equal(tierOf({ price: 1337 }), "epic");
  assert.equal(tierOf({ price: 2000 }), "legend");
  assert.equal(tierOf({ price: 20000, meta: { elite: true } }), "elite");
  assert.equal(tierOf({ tier: "epic", price: 1 }), "epic");
  assert.equal(topTier({ badge: { price: 200 }, title: { tier: "elite" } }), "elite");
  assert.equal(topTier({}), null);
});

test("every title has its own look and hints show price", () => {
  const looks = Object.values(TITLE_LOOKS);
  assert.equal(new Set(looks.map((x) => x[0])).size, looks.length);
  assert.equal(new Set(looks.map((x) => x[1])).size, looks.length);
  assert.equal(titleLook({ id: "title-1337" }).icon, "👾");
  assert.equal(cosmeticHint({ title: "Тот самый с 1337", price: 1337 }), "Тот самый с 1337 — эпический титул · 1 337 ЛК");
  assert.equal(cosmeticHint({ title: "Платиновая", price: 15000, meta: { elite: true } }, "рамка"), "Платиновая — элитная рамка · 15 000 ЛК");
});

test("animated cosmetics are mythic and only known animations pass", async () => {
  const { animOf } = await import("../../assets/js/shop-logic.mjs");
  assert.equal(animOf({ meta: { anim: "galaxy" } }), "galaxy");
  assert.equal(animOf({ anim: "coin" }), "coin");
  assert.equal(animOf({ anim: "x;background:url(evil)" }), null);
  assert.equal(tierOf({ price: 3500, meta: { anim: "glitch" } }), "mythic");
  assert.equal(topTier({ title: { tier: "elite" }, frame: { tier: "mythic" } }), "mythic");
  assert.equal(cosmeticHint({ title: "Чёрная дыра", price: 25000, anim: "galaxy" }, "рамка"), "Чёрная дыра — мифическая анимированная рамка · 25 000 ЛК");
});
