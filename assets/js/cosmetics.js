import { rpc } from "./api.js?v=2.9.1";
import { h } from "./ui.js?v=2.9.1";
import { avatarEl } from "./avatars.js?v=2.9.1";
import { shopAsset, tierOf, topTier, titleLook, cosmeticHint, animOf, ANIM_BADGES } from "./shop-logic.mjs?v=2.9.1";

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
    const anim = animOf(c.frame);
    if (anim) {
      el.title = cosmeticHint(c.frame, "рамка");
      el.classList.add("framed", "anim-frame");
      el.dataset.anim = anim;
      el.append(h("span", { class: "anim-ring" }), h("span", { class: "anim-ring2" }));
      return;
    }
    const path = shopAsset(c.frame?.asset);
    if (!path) return;
    const src = ["sm","md","btn"].includes(size) ? path.replace(/\.webp$/, "-128.webp") : path;
    const img = h("img", { class: "cosmetic-frame", src, alt: "", decoding: "async" });
    el.title = cosmeticHint(c.frame, "рамка");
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
    const badgeAnim = animOf(c.badge);
    if (badgeAnim && ANIM_BADGES[badgeAnim]) name.append(h("span", { class: "anim-badge", "data-anim": badgeAnim, title: cosmeticHint(c.badge, "значок") }, h("i", {}, ANIM_BADGES[badgeAnim])));
    const src = shopAsset(c.badge?.asset);
    if (src) name.append(h("img", { src, alt: c.badge.title || "", title: cosmeticHint(c.badge, "значок"), width: 18, height: 18 }));
    if (c.title?.title) {
      const tier = tierOf(c.title);
      title.textContent = c.title.title;
      title.classList.add("bought");
      const look = titleLook(c.title);
      title.dataset.tier = tier;
      title.dataset.icon = look.icon;
      const titleAnim = animOf(c.title);
      if (titleAnim) { title.dataset.anim = titleAnim; title.classList.add("anim-title"); }
      title.style.setProperty("--hue", look.color);
      title.title = cosmeticHint(c.title);
    }
    const top = topTier(c);
    if (top) { el.classList.add("has-bought"); el.dataset.tier = top; }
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
