import { rpc } from "./api.js?v=2.7.3";
import { h } from "./ui.js?v=2.7.3";
import { avatarEl } from "./avatars.js?v=2.7.3";
import { shopAsset } from "./shop-logic.mjs?v=2.7.3";

const cache = new Map(), pending = new Map(), requested = new Set();
let scheduled = false;
export function rememberCosmetics(id, value) {
  if (id) cache.set(id, { value, until: Date.now() + 60_000 });
}
async function flush() {
  scheduled = false;
  const ids = [...requested];
  requested.clear();
  for (let i = 0; i < ids.length; i += 200) {
    const group = ids.slice(i, i + 200);
    const data = await rpc("rpc_shop_cosmetics", { p_users: group }).catch(() => null);
    for (const id of group) {
      if (data) rememberCosmetics(id, data[id] || {});
      pending.get(id)?.resolve(data?.[id] || {});
      pending.delete(id);
    }
  }
}
function load(id) {
  const cached = cache.get(id);
  if (cached?.until > Date.now()) return Promise.resolve(cached.value);
  if (!pending.has(id)) {
    let resolve;
    const promise = new Promise((ok) => { resolve = ok; });
    pending.set(id, { promise, resolve });
    requested.add(id);
    if (!scheduled) { scheduled = true; queueMicrotask(flush); }
  }
  return pending.get(id).promise;
}
export async function loadCosmetics(users) {
  await Promise.all(users.map((u) => u?.id && !u.cosmetics ? load(u.id) : null));
}
function current(user) {
  if (user.cosmetics) return user.cosmetics;
  const cached = cache.get(user.id);
  if (cached?.until > Date.now()) return cached.value;
  return null;
}
function decorate(user, draw) {
  const c = current(user);
  if (c) draw(c);
  else if (user.id) void load(user.id).then(draw);
}
const playerName = (user) => user.displayName || user.name || user.username || "Игрок";

export function avatarWithFrame(user, size = "md") {
  const avatar = avatarEl(user.username, playerName(user), size);
  const el = h("span", { class: ["cosmetic-avatar", "cosmetic-" + size], "aria-hidden": "true" }, avatar);
  decorate(user, (c) => {
    const path = shopAsset(c.frame?.asset);
    if (!path) return;
    const src = ["sm","md","btn"].includes(size) ? path.replace(/\.webp$/, "-128.webp") : path;
    const img = h("img", { class: "cosmetic-frame", src, alt: "", decoding: "async" });
    img.onerror = () => { img.remove(); el.classList.remove("framed"); };
    el.classList.add("framed");
    el.append(img);
  });
  return el;
}
export function nameplate(user, fallback = "") {
  const title = h("small", { class: "cosmetic-title" }, fallback);
  const name = h("span", { class: "cosmetic-name" }, h("b", {}, playerName(user)));
  const el = h("span", { class: "cosmetic-nameplate" }, name, title);
  decorate(user, (c) => {
    const src = shopAsset(c.badge?.asset);
    if (src) name.append(h("img", { src, alt: c.badge.title || "", title: c.badge.title, width: 18, height: 18 }));
    if (c.title?.title) {
      title.textContent = c.title.title;
      title.classList.add("bought");
      title.title = "Титул куплен в магазине конторы";
    }
    if (c.badge || c.title || c.frame || c.background) el.classList.add("has-bought");
  });
  return el;
}
export function profileCosmetics(user, size = "lg") {
  const el = h("div", { class: "cosmetic-profile" }, avatarWithFrame(user, size), nameplate(user));
  decorate(user, (c) => {
    const src = shopAsset(c.background?.asset);
    if (src) el.style.backgroundImage = `linear-gradient(90deg, #0b151ce8, #0b151c38), url("${src}")`;
  });
  return el;
}
