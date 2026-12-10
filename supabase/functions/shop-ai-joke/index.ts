// «Анекдот от нейросети»: игрок купил услугу с темой, сайт сразу зовёт эту функцию с id заказа.
// Функция забирает заказ (только свой, только один раз), просит нейросеть сочинить анекдот и
// записывает текст сервисным ключом. Не получилось — пустой текст, база возвращает деньги.
import { createClient } from "npm:@supabase/supabase-js@2.116.0";

const ORIGINS = ["https://luzbet.lol", "https://www.luzbet.lol", "https://moreman32.github.io"];
function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("Origin") ?? "";
  const ok = ORIGINS.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  return { "Access-Control-Allow-Origin": ok ? origin : ORIGINS[0], "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin", "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
}
const json = (req: Request, body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: corsHeaders(req) });
async function readJson(req: Request, max: number): Promise<Record<string, unknown> | null> {
  const t = await req.text();
  if (t.length > max) return null;
  try { const v = JSON.parse(t); return v && typeof v === "object" && !Array.isArray(v) ? v : null; } catch { return null; }
}

const ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";
const FALLBACK_MODEL = "~deepseek/deepseek-v4-flash-latest";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SYSTEM = `Ты — автор анекдотов для LuzBet TV, внутреннего сатирического телеканала IT-конторы.
В конторе работают DBA и бэкенд-разработчики: MySQL, мастер-мастер репликация, реплики, бэкапы, PMM-алерты,
ночные дежурства, пятничные деплои, бухгалтерия, кофе. На сайте играют на виртуальную валюту «ЛК».
Сочини ОДИН короткий смешной анекдот на тему, которую прислал коллега.
Правила: по-русски; 2–5 предложений, не длиннее 450 символов; классическая форма анекдота с неожиданной
развязкой в конце; можно диалог через тире; без пояснений, заголовков, кавычек вокруг текста, эмодзи и markdown.
Если в теме есть имена коллег — шути по-доброму. Выведи только текст анекдота.`;

function clean(raw: unknown): string {
  if (typeof raw !== "string") return "";
  let t = raw.replace(/<think>[\s\S]*?<\/think>/gi, "").replace(/[*_#`>]+/g, "").trim();
  t = t.replace(/^(анекдот|вот анекдот)[^:\n]*:\s*/i, "").replace(/^["«„]+|["»“]+$/g, "").trim();
  return t.length > 600 ? t.slice(0, 600).replace(/\s+\S*$/, "") + "…" : t;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders(req) });
  if (req.method !== "POST") return json(req, { ok: false }, 405);
  const jwt = req.headers.get("Authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!jwt) return json(req, { ok: false, error: "auth" }, 401);
  const body = await readJson(req, 512);
  const order = typeof body?.order === "string" && UUID.test(body.order) ? body.order : null;
  if (!order) return json(req, { ok: false, error: "bad_request" }, 400);

  const url = Deno.env.get("SUPABASE_URL")!;
  const user = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: "Bearer " + jwt } }, auth: { persistSession: false, autoRefreshToken: false },
  });
  const service = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  const { data: claim, error } = await user.rpc("rpc_shop_ai_joke_claim", { p_order: order });
  if (error || !claim?.ok) return json(req, { ok: false, error: "claim" }, 409);

  let text = "";
  try {
    const key = Deno.env.get("TV_AI_OPENROUTER_KEY");
    if (!key) throw new Error("no key");
    const { data: model } = await service.from("tv_ai_models").select("model_id")
      .eq("provider", "openrouter").eq("active", true).order("priority", { ascending: true }).limit(1).maybeSingle();
    // Первая попытка — без размышлений (быстро), вторая — с запасом токенов, если модель всё равно «думала».
    const attempts = [{ max_tokens: 1500, reasoning: { enabled: false } }, { max_tokens: 4000 }];
    for (const extra of attempts) {
      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + key, "X-Title": "LuzBet TV" },
        body: JSON.stringify({
          model: model?.model_id || FALLBACK_MODEL,
          messages: [{ role: "system", content: SYSTEM }, { role: "user", content: "Тема: " + String(claim.topic).slice(0, 120) }],
          temperature: 1.0, ...extra,
        }),
        redirect: "error",
        signal: AbortSignal.timeout(25_000),
      });
      const data = await res.json().catch(() => null);
      const choice = data?.choices?.[0];
      text = clean(choice?.message?.content);
      console.log(JSON.stringify({ order, status: res.status, finish: choice?.finish_reason ?? null, chars: text.length,
        usage: data?.usage ?? null, error: typeof data?.error?.message === "string" ? data.error.message.slice(0, 200) : null }));
      if (text) break;
    }
  } catch (e) { console.log(JSON.stringify({ order, failed: String(e?.message || e).slice(0, 200) })); text = ""; }

  const { data: done } = await service.rpc("svc_shop_ai_joke_done", { p_order: order, p_text: text });
  return json(req, { ok: !!text, refunded: done?.refunded === true, text: text || null });
});
