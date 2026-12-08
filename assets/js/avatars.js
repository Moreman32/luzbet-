// Аватарки игроков: файлы лежат на самом сайте (assets/avatars/<логин>.webp), список — в index.json.
// Нет фото — показываем инициалы, ничего не ломается.
import { h } from "./ui.js?v=2.7.1";

let map = null, loading = null;
export function loadAvatars() {
  return (loading ||= fetch("/assets/avatars/index.json", { cache: "no-cache" })
    .then((r) => (r.ok ? r.json() : {})).catch(() => ({})).then((m) => (map = m || {})));
}
export function avatarSrc(username) {
  const a = map?.[username];
  return a?.file ? `/assets/avatars/${a.file}?v=${a.v || 1}` : null;
}
export function initials(name) {
  return String(name || "?").trim().split(/\s+/).slice(0, 2).map((x) => x[0] || "").join("").toUpperCase() || "?";
}
// Кружок с фото или инициалами. cls — размер/вариант: "sm", "md", "lg", "btn".
export function avatarEl(username, name, cls = "md") {
  const el = h("span", { class: ["ava", "ava-" + cls], "aria-hidden": "true" }, h("b", {}, initials(name)));
  const add = () => {
    const src = avatarSrc(username);
    if (!src) return;
    const im = h("img", { src, alt: "", loading: "lazy", decoding: "async" });
    im.onerror = () => { im.remove(); el.classList.remove("has-photo"); };
    im.onload = () => el.classList.add("has-photo");
    el.append(im);
  };
  if (map) add(); else void loadAvatars().then(add);
  return el;
}
