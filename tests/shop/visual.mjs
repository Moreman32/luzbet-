import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";

const output = process.env.SHOP_SCREENSHOTS || "/tmp/luzbet-shop-screenshots";
const origin = process.env.SHOP_BASE || "http://127.0.0.1:4173";
const executablePath = process.env.CHROMIUM_PATH;
await mkdir(output, { recursive: true });
const stock = JSON.parse(await readFile(new URL("../../assets/shop/catalog.json", import.meta.url))).items;
const item = (id) => stock.find((x) => x.id === id);
const wearable = (frame, badge, title, background) => Object.fromEntries(
  [frame, badge, title, background].map((id) => [item(id).kind, item(id)]));
const me = { id: "00000000-0000-4000-8000-000000000001", username: "qa_demo_anya", displayName: "Аня из бухгалтерии",
  balance: 7600, role: "admin", status: "active", shopAllowed: true, mfaRequired: false, shopGifts: [], daily: { claimedToday: true },
  seed: { id: "demo", serverSeedHash: "demo", clientSeed: "demo", nextNonce: 0 }, activeRounds: [] };
const author = { id: me.id, username: me.username, name: me.displayName, cosmetics: wearable("frame-neon","badge-coffee","title-rollback","background-servers") };
const colleague = { id: "00000000-0000-4000-8000-000000000002", name: "Павел из архива", username: "qa_demo_pasha",
  cosmetics: wearable("frame-gold","badge-crown","title-backup","background-vault") };
const third = { id: "00000000-0000-4000-8000-000000000003", name: "Лера из поддержки", username: "qa_demo_lera",
  cosmetics: wearable("frame-laurel","badge-duck","title-indexes","background-space") };
const created_at = new Date().toISOString();
const message = "Павел, спасибо за ночной бэкап. Архив официально выжил!";
let balance = me.balance;
let orders = [
  { id: "e-1", item_id: "svc-shoutout", title: "Заказ в эфир", payload: message, status: "queued", created_at, target: colleague.name },
  { id: "e-2", item_id: "svc-ticker", title: "Своя строка", payload: "Реплика догнала пятницу. Просьба не перезапускать.", status: "airing", created_at },
  { id: "e-3", item_id: "svc-portrait", title: "Сотрудник часа", status: "expired", created_at, refund_tx_id: 8 },
];
const purchase = new Set(["frame-neon", "badge-coffee", "title-rollback", "background-servers"]);
const catalog = () => ({ balance, equipped: author.cosmetics, players: [colleague, third], orders,
  gifts: [{ title: "Кофеман", sender: colleague.name, bought_at: created_at }],
  items: stock.map((x) => ({ ...x, on_sale: true, owned: purchase.has(x.id) })) });
const leader = (p, value, n) => ({ ...p, displayName: p.name, balance: value, balanceRank: n, wagered: value * 7, net: n * 117 });
const adminOrders = () => orders.map((o) => ({ ...o, price: item(o.item_id).price, author: author.name,
  user_id: author.id, author_username: author.username, target_user: o.target ? colleague.id : null, target_username: colleague.username }));
const visualRpc = (name, args) => {
  if (name === "rpc_me") return { ...me, balance };
  if (name === "rpc_shop_catalog") return catalog();
  if (name === "rpc_shop_cosmetics") return Object.fromEntries([author,colleague,third].map((p) => [p.id,p.cosmetics]));
  if (name === "rpc_shop_equip") {
    if (args.p_item) author.cosmetics[args.p_kind] = item(args.p_item);
    else delete author.cosmetics[args.p_kind];
    return { ok: true, equipped: author.cosmetics };
  }
  if (name === "rpc_shop_buy") {
    const product = item(args.p_item);
    balance -= product.price;
    if (product.kind === "service") orders = [{ id: "new", item_id: product.id, title: product.title, payload: args.p_payload,
      target: colleague.name, status: "queued", created_at }, ...orders];
    else if (!args.p_target) purchase.add(product.id);
    return { ok: true, balance };
  }
  if (name === "rpc_leaderboard") return { players: [leader(colleague, 19020, 1), leader(author, balance, 2), leader(third, 6310, 3)] };
  if (name === "rpc_admin_overview") return { byGame: {} };
  if (name === "rpc_admin_shop_orders") return adminOrders();
  if (name === "rpc_admin_shop_items") return { items: catalog().items.map((i) => ({ ...i, enabled: true })),
    refunded: 400, daily: [{ day: "2026-12-08", gross: 4500, refunds: 400 }], top: [{ item: "frame-neon", sales: 3 }] };
  if (name === "rpc_tv_live") return { server_time: new Date().toISOString() };
  return {};
};
const browser = await chromium.launch({ executablePath, headless: true });
const errors = [];
const localOrigin = new URL(origin);
const serverFilter = (url) => url.host !== localOrigin.host;
const shot = (page, name, fullPage = false) => page.screenshot({ path: join(output, name + ".jpg"), type: "jpeg", quality: 87, fullPage });
async function site(viewport) {
  const page = await browser.newPage({ viewport, reducedMotion: "reduce" });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(serverFilter, async (route) => {
    const url = new URL(route.request().url());
    const rpc = url.pathname.match(/\/rest\/v1\/rpc\/(.+)$/)?.[1];
    if (rpc) return route.fulfill({ json: visualRpc(rpc, route.request().postDataJSON() || {}) });
    return route.fulfill({ json: [] });
  });
  const session = { access_token: "test-only", refresh_token: "test-only", token_type: "bearer",
    expires_at: Math.floor(Date.now() / 1000) + 3600, expires_in: 3600, user: { id: me.id } };
  await page.addInitScript((value) => {
    localStorage.setItem("luzbet2-auth", JSON.stringify(value));
    localStorage.setItem("lb-ny-order-2027", "1");
  }, session);
  return page;
}

try {
  const page = await site({ width: 1400, height: 980 });
  await page.goto(origin + "/#/shop");
  await page.getByRole("heading", { name: "Канцелярская", exact: true }).waitFor();
  await shot(page, "01-shop-desktop");

  const mobile = await site({ width: 390, height: 844 });
  await mobile.goto(origin + "/#/shop");
  await mobile.getByRole("heading", { name: "Канцелярская", exact: true }).waitFor();
  const wide = await mobile.locator("body").evaluate((body) => body.scrollWidth <= innerWidth ? [] : [...body.querySelectorAll("*")]
    .filter((e) => e.getBoundingClientRect().right > innerWidth + 1)
    .slice(0, 15).map((e) => [e.tagName, e.className, Math.round(e.getBoundingClientRect().right)]));
  assert.deepEqual(wide, []);
  await shot(mobile, "02-shop-mobile");
  await mobile.close();

  const product = page.locator("article").filter({ has: page.getByRole("heading", { name: "Канцелярская", exact: true }) });
  await product.getByRole("button", { name: "Купить" }).click();
  await page.getByRole("dialog", { name: "Подтвердить покупку" }).waitFor();
  await shot(page, "03-buy");
  await page.keyboard.press("Escape");
  assert.equal(await product.getByRole("button", { name: "Купить" }).evaluate((e) => e === document.activeElement), true);
  await product.getByRole("button", { name: "Подарить" }).click();
  await page.getByLabel("Кому подарить").selectOption(colleague.id);
  await shot(page, "04-gift");
  await page.getByRole("dialog").getByRole("button", { name: "Подарить" }).click();
  await page.getByText("Подарок отправлен.").waitFor();

  await page.getByRole("button", { name: "Эфир", exact: true }).click();
  const shoutout = page.locator("article").filter({ has: page.getByRole("heading", { name: "Заказ в эфир", exact: true }) });
  await shoutout.getByRole("button", { name: "Купить" }).click();
  await page.getByLabel("Кому передать привет").selectOption(colleague.id);
  await page.getByLabel("Текст для эфира").fill("Привет! <b>Тег остаётся текстом.</b>");
  assert.equal(await page.locator(".shop-tv-preview p b").count(), 0);
  await shot(page, "05-shoutout-form");
  await page.getByRole("dialog").getByRole("button", { name: "Подтвердить" }).click();
  await page.getByText("Заказ принят.").waitFor();
  await page.getByRole("heading", { name: "Мои заказы" }).scrollIntoViewIfNeeded();
  await page.locator(".shop-orders").last().screenshot({ path: join(output, "06-my-orders.jpg"), quality: 88 });
  await page.goto(origin + "/#/admin");
  await page.getByRole("button", { name: "Магазин", exact: true }).click();
  await page.getByRole("heading", { name: "Эфирные заказы" }).waitFor();
  await page.getByRole("button", { name: "Снять заказ" }).first().waitFor();
  await page.locator(".toast").last().waitFor({ state: "hidden" });
  await shot(page, "07-staff");
  await page.goto(origin + "/#/rating");
  await page.getByText("Павел из архива", { exact: true }).waitFor();
  await page.locator(".rating-board .cosmetic-frame").first().waitFor();
  await shot(page, "08-rating");
  await page.close();

  for (const scene of ["shoutout", "ticker", "banner", "portrait"]) {
    const tv = await browser.newPage({ viewport: { width: 1600, height: 900 }, reducedMotion: "reduce" });
    tv.on("pageerror", (e) => errors.push(e.message));
    await tv.addInitScript(() => {
      localStorage.setItem("luzbet-tv-device", "a".repeat(64));
      localStorage.setItem("luzbet2-auth", JSON.stringify({ access_token: "test-only", refresh_token: "test-only",
        token_type: "bearer", expires_at: Math.floor(Date.now() / 1000) + 3600, expires_in: 3600, user: { id: "visual-tester" } }));
    });
    const start = Date.now() - 13_000;
    const iso = (t) => new Date(t).toISOString();
    const metrics = { rounds: 192, active_players: 21, wagered: 45340, paid: 38304, player_net: -7036, house_net: 7036 };
    const stats = { ok: true, version: 2, timezone: "Asia/Nicosia", generated_at: iso(Date.now()), personal_data: true,
      today: metrics, week: metrics, month: metrics, all_time: metrics, daily: Array.from({ length: 14 }, (_, day) => ({ day: "2026-12-" + String(day + 1).padStart(2, "0"), rounds: day * 12 })), hourly: Array.from({ length: 24 }, (_, hour) => ({
        hour, rounds: hour < 8 ? 0 : (hour * 13 + 19) % 35, wagered: 15, paid: 8,
      })), games: { today: [], week: [], month: [], all_time: [] }, participants: {}, editorial_events: [] };
    const shoutout = { id: "greeting", author, target: colleague, payload: message };
    const current = scene === "shoutout" ? { id: "shoutout", kind: "news", duration: 25, started_at: iso(start),
      ends_at: iso(start + 25000), script: { headline: "Привет в эфир" }, show: { title: "Привет в эфир",
        program: "news", intro: "news", pose: "desk", headline: "ПРИВЕТ В ЭФИР", parts: [message],
        title_seconds: 3, part_seconds: 22, gap_seconds: 0, shoutout } }
      : { id: "dashboard", kind: "dashboard", duration: 180, started_at: iso(start), ends_at: iso(start + 180000), page_seconds: 180 };
    const settings = { page_seconds: 180, show_starts: 9, show_ends: 17,
      egg_feed: scene === "banner" ? [{ id: "shop-demo", kind: "shop", title: "Золото конторы", item_kind: "frame", author: colleague }] : [],
      ticker_custom: scene === "ticker" ? [{ author, payload: "Реплика догнала пятницу. Просьба не перезапускать." }] : [],
      shop_portrait: scene === "portrait" ? { id:"qa-portrait", author: colleague, expires_at: iso(start + 600000) } : null };
    await tv.route(serverFilter, (route) => {
      const action = route.request().method() === "POST" && route.request().postDataJSON()?.action;
      return route.fulfill({ json: action === "stats" || route.request().url().includes("tv-stats-v2") ? stats
        : { server_time: iso(Date.now()), current, control: "running", version: 1, settings } });
    });
    await tv.goto(origin + "/tv/?office=private");
    const selector = { shoutout: "#shopCredits", ticker: "#ticker", banner: "#eggBanner.on", portrait: "#shopPortrait" }[scene];
    await tv.locator(selector).waitFor();
    if (scene !== "shoutout") {
      const dash = tv.locator("#dashboard");
      await tv.locator(".db-kpis").waitFor({ timeout: 9000 }).catch(async (err) => {
        throw new Error(scene + " dashboard: " + await dash.innerText(), { cause: err });
      });
    }
    if (scene === "ticker") {
      assert.match(await tv.locator("#ticker").textContent(), /Реплика догнала пятницу/);
      await tv.addStyleTag({ content: "#tickerTrack{animation:none!important}" });
    }
    if (scene === "shoutout") assert.equal(await tv.locator("#speech").textContent(), message);
    await shot(tv, "tv-" + scene);
    await tv.close();
  }
  assert.deepEqual(errors, []);
  console.log("Store and TV screenshots saved to " + output);
} finally {
  await browser.close();
}
