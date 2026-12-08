import { shopAsset } from "../assets/js/shop-logic.mjs?v=2.7.7";

let avatars = {};
export async function loadShopAvatars() {
  const response = await fetch("/assets/avatars/index.json", { cache: "no-cache" }).catch(() => null);
  if (response?.ok) avatars = await response.json().catch(() => ({}));
}
function node(tag, cls, content) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (content) el.textContent = content;
  return el;
}
function picture(src, cls) {
  const img = node("img", cls);
  img.src = src;
  img.alt = "";
  img.addEventListener("error", () => img.remove(), { once: true });
  return img;
}
export function shopPerson(person, { photo = true, title = false } = {}) {
  const name = person?.name || "Коллега";
  const cosmetics = person?.cosmetics;
  const personEl = node("span", "tv-shop-person");
  if (photo) {
    const avatar = node("span", "tv-shop-avatar");
    const portrait =  node("span", "tv-shop-photo", name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase());
    const av = Object.hasOwn(avatars, person?.username) ? avatars[person.username] : null;
    if (/^[a-z0-9_-]+\.webp$/i.test(av?.file || "")) {
      portrait.append(picture("/assets/avatars/" + av.file + "?v=" + encodeURIComponent(av.v || 1), ""));
    }
    const frame = shopAsset(cosmetics?.frame?.asset);
    avatar.append(portrait);
    if (frame) { avatar.classList.add("framed"); avatar.append(picture(frame.replace(/\.webp$/, "-128.webp"), "tv-shop-frame")); }
    personEl.append(avatar);
  }
  const lines = node("span", "tv-shop-person-lines");
  const handle = node("span", "tv-shop-name", name);
  const badge = shopAsset(cosmetics?.badge?.asset);
  if (badge) handle.append(picture(badge, "tv-shop-badge"));
  lines.append(handle);
  if (title && cosmetics?.title?.title) lines.append(node("small", "", cosmetics.title.title));
  personEl.append(lines);
  return personEl;
}

export function paintPortrait(order, now) {
  const old = document.getElementById("shopPortrait");
  if (!order?.author || Date.parse(order.expires_at) <= now) { old?.remove(); return; }
  const key = JSON.stringify(order.author) + order.id;
  if (old?.dataset.key === key) return;
  const box = old || node("aside", "tv-shop-portrait");
  box.id = "shopPortrait";
  box.dataset.key = key;
  box.replaceChildren(node("b", "", "СОТРУДНИК ЧАСА"), shopPerson(order.author, { title: true }));
  const src = shopAsset(order.author.cosmetics?.background?.asset);
  box.style.backgroundImage = src ? `linear-gradient(90deg, #102126ee, #10212680), url("${src}")` : "";
  if (!old) document.getElementById("screen").append(box);
}
