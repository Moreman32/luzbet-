// LuzBet TV — простой эфир: генерация шуток, автопроверка, выбор модели, тест.
// Ключ нейросети (TV_AI_OPENROUTER_KEY) живёт только на сервере.
import { createClient } from "npm:@supabase/supabase-js@2.116.0";
import { corsHeaders, json, readJson, env } from "../_shared/http.ts";

const PROGRAMS = ["news", "times", "finance", "science", "weather", "investigation", "court", "shopping", "awards", "sport", "evening"];
const service = () => createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false, autoRefreshToken: false } });

const SYSTEM = `Ты — главный автор юмористической телепередачи LuzBet TV. Её показывают на телевизоре в офисе отдела баз данных: DBA и бэкенд-разработчики (MySQL, хранимые процедуры, репликация мастер-мастер, InnoDB, блокировки, EXPLAIN, ClickHouse, Greenplum, PMM, Zabbix, дежурства, релизы, совещания, дедлайны). Ведущий — Стас: невозмутимый, сухой, саркастичный, сообщает абсурд с каменным лицом.
Пиши по-русски. Смешно, умно, коротко, как хорошая сатирическая новость или стендап. Конкретная нелепость важнее общих слов. Без пошлости, мата, политики, реальных стран, политиков, компаний и реальных имён людей. Не упоминай кошек, котов и президента Бусинку. Не объясняй шутку, не морализируй, без канцелярита ради канцелярита и без бесконечных «министерств».
Шутка показывается в три захода с паузой в шесть минут: 1) завязка — цепляет и понятна сама по себе; 2) развитие — абсурд нарастает; 3) панчлайн — неожиданный поворот, ради которого стоило ждать.
Ответ — только JSON-объект без пояснений.`;

function userPrompt(ctx: any) {
  const s = ctx.settings || {};
  const lines = [
    ctx.topic ? `Тема: «${ctx.topic.name}». Заготовка-идея (можно уйти от неё): ${ctx.topic.body}` : "Тема: свободная, из жизни отдела баз данных.",
    ctx.style ? `Стиль юмора: ${ctx.style}.` : "",
    ctx.guest ? `Можно (не обязательно) задействовать вымышленного героя: ${ctx.guest.name} — ${ctx.guest.body}` : "",
    s.style ? `Пожелание владельца эфира: ${String(s.style).slice(0, 500)}` : "",
    ctx.recent?.length ? `Не повторяй эти недавние сюжеты: ${ctx.recent.slice(0, 25).join(" | ")}` : "",
    `Формат ответа:
{"show_title":"смешное название передачи, 2–4 слова, до 30 символов","program":"одно из: ${PROGRAMS.join(", ")} — под настроение шутки","headline":"заголовок новости до 60 символов","parts":["завязка 60–150 символов","развитие 60–150 символов","панчлайн 40–150 символов"]}
Каждая часть — одно-два коротких предложения, без слов длиннее 30 букв.`,
  ];
  return lines.filter(Boolean).join("\n");
}

function parseJoke(text: string) {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw Error("Модель вернула не JSON");
  const j = JSON.parse(m[0]);
  return {
    show_title: String(j.show_title || "").trim(),
    program: PROGRAMS.includes(j.program) ? j.program : "news",
    headline: String(j.headline || "").trim(),
    parts: Array.isArray(j.parts) ? j.parts.map((x: unknown) => String(x).trim()).filter(Boolean).slice(0, 3) : [],
  };
}

async function callModel(s: any, system: string, user: string) {
  const key = Deno.env.get("TV_AI_OPENROUTER_KEY");
  if (!key) throw Error("Не задан ключ TV_AI_OPENROUTER_KEY");
  const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json", "HTTP-Referer": "https://luzbet.lol", "X-Title": "LuzBet TV" },
    body: JSON.stringify({
      model: s.model,
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
      max_tokens: 900,
      temperature: 1,
      response_format: { type: "json_object" },
      usage: { include: true },
      reasoning: { enabled: false },
    }),
    signal: AbortSignal.timeout(45000),
  });
  const data: any = await r.json().catch(() => ({}));
  if (!r.ok) throw Error("Нейросеть ответила ошибкой " + r.status + (data?.error?.message ? ": " + String(data.error.message).slice(0, 160) : ""));
  const u = data.usage || {};
  const cost = Number.isFinite(u.cost)
    ? u.cost
    : ((u.prompt_tokens || 0) * Number(s.input_price) + (u.completion_tokens || 0) * Number(s.output_price)) / 1e6;
  return { text: String(data.choices?.[0]?.message?.content || ""), cost };
}

// Одна попытка: контекст → модель → автопроверка в БД (лучше из двух вариантов при отказе).
async function generate(db: any) {
  const { data: ctx, error } = await db.rpc("svc_tv_show_context");
  if (error) throw Error("context_unavailable");
  const s = ctx.settings;
  if (Number(ctx.spent_today) >= Number(s.daily_budget)) return { ok: false, error: "Дневной бюджет исчерпан" };
  let res: any = { ok: false, error: "не запускалось" };
  for (let attempt = 0; attempt < 2; attempt++) {
    let call;
    try {
      call = await callModel(s, SYSTEM, userPrompt(ctx) + (attempt ? `\nПредыдущий вариант отклонён: ${res.error}. Исправь.` : ""));
    } catch (e) {
      await db.rpc("svc_tv_show_fail", { p_model: s.model, p_cost: 0, p_error: String((e as Error).message) });
      return { ok: false, error: String((e as Error).message) };
    }
    let joke;
    try {
      joke = parseJoke(call.text);
    } catch (e) {
      await db.rpc("svc_tv_show_fail", { p_model: s.model, p_cost: call.cost, p_error: String((e as Error).message) });
      res = { ok: false, error: String((e as Error).message) };
      continue;
    }
    const ing = await db.rpc("svc_tv_show_ingest", { p: { ...joke, model: s.model, cost: call.cost } });
    res = ing.error ? { ok: false, error: "Ошибка записи" } : { ...ing.data, joke };
    if (res.ok) return res;
  }
  return res;
}

const loginHits = new Map<string, { at: number; n: number }>();
let catalog: { at: number; models: any[] } | null = null;
async function models() {
  if (catalog && Date.now() - catalog.at < 6 * 3600e3) return catalog.models;
  const r = await fetch("https://openrouter.ai/api/v1/models", { signal: AbortSignal.timeout(10000) });
  const data: any = await r.json();
  const list = (data.data || [])
    .filter((m: any) => m.architecture?.output_modalities?.includes("text") && m.supported_parameters?.includes("response_format") && Number(m.pricing?.completion) > 0)
    .map((m: any) => ({
      id: m.id,
      name: String(m.name).slice(0, 120),
      input_price: Math.round(Number(m.pricing.prompt) * 1e6 * 10000) / 10000,
      output_price: Math.round(Number(m.pricing.completion) * 1e6 * 10000) / 10000,
      created: m.created || 0,
    }))
    .filter((m: any) => Number.isFinite(m.input_price) && Number.isFinite(m.output_price));
  catalog = { at: Date.now(), models: list };
  return list;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(req) });
  if (req.method !== "POST") return json(req, { error: "method_not_allowed" }, 405);
  const body: any = await readJson(req, 20000);
  if (!body || typeof body.action !== "string") return json(req, { error: "invalid_payload" }, 400);
  const p = body.payload && typeof body.payload === "object" ? body.payload : {};
  const db = service();

  // Телевизор: вход по одному паролю → ограниченный токен устройства.
  if (body.action === "tv_login") {
    const ip = (req.headers.get("x-forwarded-for") || "?").split(",")[0].slice(0, 64);
    const now = Date.now(), hit = loginHits.get(ip);
    if (hit && now - hit.at < 600000 && hit.n >= 8) return json(req, { error: "too_many_attempts" }, 429);
    const install = typeof p.installation_id === "string" && /^[0-9a-f-]{36}$/i.test(p.installation_id) ? p.installation_id : null;
    const r = await db.rpc("svc_tv_password_login", { p_password: String(p.password || "").slice(0, 200), p_installation: install });
    if (r.error) return json(req, { error: "unavailable" }, 503);
    if (!r.data?.ok) {
      loginHits.set(ip, hit && now - hit.at < 600000 ? { at: hit.at, n: hit.n + 1 } : { at: now, n: 1 });
      if (loginHits.size > 5000) loginHits.clear();
      return json(req, { error: r.data?.error || "invalid_password" }, r.data?.error === "too_many_attempts" ? 429 : 401);
    }
    return json(req, { token: r.data.token });
  }

  // Cron: пополнение запаса.
  const worker = req.headers.get("x-tv-show-worker");
  if (worker) {
    const a = await db.rpc("rpc_tv_editorial_cron_auth", { p_token: worker });
    if (a.error || a.data !== true || body.action !== "refill") return json(req, { error: "forbidden" }, 403);
    const out = [];
    for (let i = 0; i < 2; i++) {
      const { data: ctx } = await db.rpc("svc_tv_show_context");
      if (!ctx || ctx.stock >= ctx.settings.stock_target || !ctx.settings.auto_generate) break;
      const r = await generate(db);
      out.push(r.ok ? "ok" : r.error);
      if (!r.ok && /бюджет|ключ|ошибкой/.test(r.error)) break;
    }
    return json(req, { done: out });
  }

  // Пульт: обычная сессия LuzBet администратора (+MFA), права проверяет SQL.
  const token = req.headers.get("Authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return json(req, { error: "unauthorized" }, 401);
  const caller = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
    global: { headers: { Authorization: "Bearer " + token } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const auth = await caller.rpc("rpc_tv_show", { p_action: "auth", p: {} });
  if (auth.error) {
    const m = auth.error.message || "";
    return json(req, { error: m.includes("mfa_required") ? "mfa_required" : "forbidden" }, 403);
  }
  try {
    if (body.action === "models") return json(req, { models: await models() });
    if (body.action === "test") {
      const r = await generate(db);
      const st = await caller.rpc("rpc_tv_show", { p_action: "status", p: {} });
      return json(req, { result: r, status: st.data });
    }
    if (body.action === "key_status") return json(req, { configured: !!Deno.env.get("TV_AI_OPENROUTER_KEY") });
    if (!["status", "save", "power", "show_now", "breaking_test", "reject", "tv_password"].includes(body.action)) return json(req, { error: "unknown_action" }, 400);
    const r = await caller.rpc("rpc_tv_show", { p_action: body.action, p });
    if (r.error) {
      const known = ["breaking_active", "no_rounds", "password_too_short", "forbidden", "mfa_required"].find((x) => r.error.message.includes(x));
      return json(req, { error: known || "invalid_request" }, known === "forbidden" || known === "mfa_required" ? 403 : 400);
    }
    return json(req, r.data);
  } catch (e) {
    return json(req, { error: String((e as Error).message || "unavailable").slice(0, 200) }, 503);
  }
});
