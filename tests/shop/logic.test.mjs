import test from "node:test";
import assert from "node:assert/strict";
import { equipAction, payloadText, shopAsset, shopAwardLine, shopTickerLines } from "../../assets/js/shop-logic.mjs";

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
  assert.deepEqual(shopAwardLine({ ...entry, kind: "shop" }, true), {
    icon: "🛒", text: "Паша купил(а) рамку «Неон казино»", sum: "",
  });
  assert.equal(shopAwardLine({ ...entry, kind: "gift" }, false).text.includes("Паша"), false);
  assert.deepEqual(shopTickerLines([{ payload: "<b>Привет</b>", author }], true), ["<b>Привет</b> · заказ: Паша"]);
  assert.deepEqual(shopTickerLines([{ payload: "Данные офиса", author }], false), []);
  assert.equal(shopAsset("https://example.com/frame.webp"), null);
});
