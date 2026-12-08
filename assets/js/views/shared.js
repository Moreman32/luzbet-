import { h, fmt, reducedMotion } from "../ui.js?v=2.7.0";
import { meme } from "../memes.js?v=2.7.0";
import { sfx } from "../sound.js?v=2.7.0";
import { maybeRare } from "../rare.js?v=2.7.0";

const BIG_WIN_IMAGES = ["assets/img/big-win.png", "assets/img/big-win1.png", "assets/img/big-win2.png"];
const GAME_EMOJI = { roulette: "🎡", bj: "🃏", dice: "🎲", mines: "💣", crash: "🚀", slots: "🎰", plinko: "🔵", horse: "🐎", hl: "🔮" };
// Games where the rare event also spawns a real object that escapes onto the whole page — not just
// the small note card. Roulette has its own escape (looseBall from the wheel, see roulette.js).
const ESCAPE_MAP = {
  bj: { selector: ".bj-table", content: "🃏", className: "lb-emoji" },
  dice: { selector: ".dice-stage", content: "🎲", className: "lb-emoji" },
  crash: { selector: ".gk-stage", content: "🚀", className: "lb-emoji" },
  mines: { selector: ".gk-stage", content: "💣", className: "lb-emoji" },
  plinko: { selector: ".gk-stage", className: "pl-loose-ball", size: 34 },
  hl: { selector: ".hl-table", content: "🃏", className: "lb-emoji" },
  slots: { selector: ".sl-stage", content: "🍒", className: "lb-emoji" },
  horse: { selector: ".hr-stage", content: "🐎", className: "lb-emoji" },
};

// Rare (≈4% per round), purely cosmetic flourish shown after the real result is already credited —
// same idea as bigWin() but tiny, quick, and can fire on a loss too. Silently does nothing if the
// game has no "<game>.rareWin"/"<game>.rareLoss" lines in the meme catalog, so it's safe to call
// from any game unconditionally. For games in ESCAPE_MAP it also sends a real object bouncing
// across the whole page (see looseObject) — actual out-of-the-ordinary behavior, not just a toast.
export function maybeFunnyEvent(game, net, rare = false) {
  try { if (maybeRare(game, net, rare)) return; } catch { /* редкость — украшение */ }
  if (!net || Math.random() >= 0.04) return;
  const kind = net > 0 ? "rareWin" : "rareLoss";
  const line = meme(`${game}.${kind}`);
  if (!line) return;
  const emoji = GAME_EMOJI[game] || "🎪";
  const el = h("div", { class: ["funnyEvent", net > 0 ? "up" : "down"], role: "status" },
    h("div", { class: "inner" },
      h("div", { class: "emoji" }, emoji),
      h("div", { class: "eyebrow" }, net > 0 ? "Особое мнение комиссии" : "Служебная записка"),
      h("p", {}, line),
      h("small", { class: "funny-note" }, "Шутка кассы, примерно раз в 25 раундов, без премии. Настоящие редкости — на странице «Пасхалки».")));
  el.addEventListener("click", () => el.remove());
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 6000);
  const esc = ESCAPE_MAP[game];
  if (esc) looseObject(document.querySelector(esc.selector), esc);
}

// Rare, dramatic, dismissible. Purely cosmetic: shown after the authoritative result is already credited.
export function bigWin(amount) {
  const img = BIG_WIN_IMAGES[Math.floor(Math.random() * BIG_WIN_IMAGES.length)];
  const el = h("div", { class: "bigwin", role: "dialog", "aria-label": "Крупный выигрыш", tabindex: "-1" },
    h("div", { class: "inner" },
      h("div", { class: "eyebrow" }, "Крупный выигрыш"),
      h("img", { src: img, alt: "", width: 280 }),
      h("div", { class: "amount" }, "+" + fmt(amount) + " ЛК"),
      h("p", { class: "meme-line" }, meme("win.big")),
      h("p", { class: "muted", style: { fontSize: "12px" } }, "Нажмите, чтобы продолжить")));
  const close = () => { el.remove(); document.removeEventListener("keydown", close); };
  el.addEventListener("click", close);
  document.addEventListener("keydown", close);
  document.body.appendChild(el);
  el.focus();
  setTimeout(close, 7000);
}

// Rare, purely cosmetic gag: a real fixed-position element pops off some part of a game and bounces
// around the WHOLE page — not just the game card — for a couple of seconds, then fades. Fire-and-
// forget: it never blocks or delays the real game animation, and it plays no part in the actual
// result, which is already decided server-side by the time this is called.
export function looseObject(originEl, { content = "", className = "", size = 64, duration = 4000, trail = true } = {}) {
  if (reducedMotion() || !originEl) return;
  const r = originEl.getBoundingClientRect();
  const el = document.createElement("div");
  el.className = "lb-loose " + className;
  el.style.width = el.style.height = size + "px";
  if (content) { el.textContent = content; el.style.fontSize = Math.round(size * 0.85) + "px"; }
  document.body.appendChild(el);
  const half = size / 2;
  let x = r.left + r.width / 2, y = r.top + Math.min(r.height / 2, innerHeight / 2);
  let vx = (Math.random() < 0.5 ? -1 : 1) * (7 + Math.random() * 7), vy = -(Math.random() * 5 + 13);
  const gravity = 0.55, bounce = 0.72, t0 = performance.now();
  let n = 0, lastBonk = 0;
  const bonk = (now) => { if (now - lastBonk > 140) { lastBonk = now; try { sfx.bonk(); } catch { /* звук — украшение */ } } };
  function frame(now) {
    vy += gravity; x += vx; y += vy;
    const w = window.innerWidth, hgt = window.innerHeight, remaining = duration - (now - t0);
    if (x < half) { x = half; vx = Math.abs(vx) * bounce; bonk(now); } else if (x > w - half) { x = w - half; vx = -Math.abs(vx) * bounce; bonk(now); }
    if (y > hgt - half) { y = hgt - half; vy = -Math.abs(vy) * bounce; bonk(now); if (remaining > 400 && Math.abs(vy) < 4) vy = -(9 + Math.random() * 5); }
    el.style.transform = `translate(${x - half}px, ${y - half}px) rotate(${x * 2}deg)`;
    if (trail && n++ % 2 === 0) {
      const t = document.createElement("i");
      t.className = "lb-trail";
      t.style.width = t.style.height = Math.max(8, size * 0.35) + "px";
      t.style.transform = `translate(${x - size * 0.175}px, ${y - size * 0.175}px)`;
      document.body.appendChild(t);
      setTimeout(() => t.remove(), 650);
    }
    if (remaining > 0) requestAnimationFrame(frame);
    else { el.classList.add("fade"); setTimeout(() => el.remove(), 300); }
  }
  requestAnimationFrame(frame);
}
// Roulette's own ball uses a dedicated round style rather than an emoji; thin wrapper kept for its call site.
export function looseBall(originEl) { looseObject(originEl, { className: "rl-loose-ball", size: 34 }); }

const SUITS = ["♠", "♥", "♦", "♣"];
const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
export const cardLabel = (c) => RANKS[c % 13] + SUITS[Math.floor(c / 13) % 4];
export function cardEl(c, delay = 0) {
  if (c === null) return h("div", { class: "pcard back", "aria-label": "Закрытая карта", style: { animationDelay: delay + "ms" } }, h("div", { class: "c" }, "LB"));
  const s = Math.floor(c / 13) % 4, red = s === 1 || s === 2;
  return h("div", { class: ["pcard", red ? "red" : ""], "aria-label": cardLabel(c), style: { animationDelay: delay + "ms" } },
    h("div", { class: "tl" }, RANKS[c % 13], h("small", {}, SUITS[s])), h("div", { class: "c" }, SUITS[s]));
}
