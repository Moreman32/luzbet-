// «Анекдот от нейросети»: заказ из магазина прерывает эфир плашкой поверх любого кадра.
// Сервер отдаёт { id, payload: тема, text, author, started_at, expires_at } только офисному ТВ.
import { shopPerson } from "./shop.js?v=2";

let timer = 0;
function node(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
}
export function paintAiJoke(order, now) {
  const old = document.getElementById("aiJoke");
  const end = Date.parse(order?.expires_at);
  if (!order?.id || !order.text || !(end > now)) {
    if (old) { old.classList.remove("on"); setTimeout(() => !old.classList.contains("on") && old.remove(), 500); }
    return;
  }
  if (old?.dataset.id === order.id) return;
  old?.remove();
  const box = node("section", "ai-joke");
  box.id = "aiJoke";
  box.dataset.id = order.id;
  const card = node("div", "ai-joke-card");
  const head = node("div", "ai-joke-head");
  head.append(node("b", "", "🤖 АНЕКДОТ ПО ЗАКАЗУ"), node("span", "", "Тема: " + String(order.payload || "").slice(0, 120)));
  const text = node("p", "ai-joke-text", String(order.text).slice(0, 600));
  if (text.textContent.length > 330) text.classList.add("long");
  const foot = node("div", "ai-joke-foot");
  foot.append("Заказал(а): ", shopPerson(order.author, { title: true }));
  const bar = node("i", "ai-joke-bar");
  bar.style.animationDuration = Math.max(1, (end - now) / 1000) + "s";
  card.append(head, text, foot, bar);
  box.append(card);
  document.getElementById("screen").append(box);
  requestAnimationFrame(() => box.classList.add("on"));
  clearTimeout(timer);
  timer = setTimeout(() => paintAiJoke(null, Date.now()), end - now);
}
