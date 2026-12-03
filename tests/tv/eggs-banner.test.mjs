import test from "node:test";
import assert from "node:assert/strict";
const { eggLine } = await import("../../tv/eggs-banner.js");

test("плашка пасхалки: имя только на офисном экране, сумма с ЛК", () => {
  const e = { name: "Григорий Б.", title: "Заместитель главбуха", kind: "egg", reward: 1000 };
  assert.deepEqual(eggLine(e, true), { icon: "🥚", text: "Григорий Б. нашёл пасхалку «Заместитель главбуха»", sum: "+" + (1000).toLocaleString("ru-RU") + " ЛК" });
  assert.equal(eggLine(e, false).text, "Кто-то из игроков нашёл пасхалку «Заместитель главбуха»");
  assert.equal(eggLine({ ...e, kind: "rare", title: "Кубик встал на ребро" }, true).icon, "✨");
});
