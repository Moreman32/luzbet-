// Rendering helpers only. Production timing and decisions belong to the database.
export const CLIENT_VERSION = "show-3.0.0";
export function remainingSeconds(frame, serverNow) {
  return Math.max(0, Math.ceil((Date.parse(frame?.ends_at) - serverNow) / 1000)) || 0;
}
export function dashboardPosition(frame, serverNow, seconds = 180) {
  const start = Date.parse(frame.segment_started_at || frame.started_at);
  return (frame.page || 0) + Math.max(0, Math.floor((serverNow - start + (frame.page_offset || 0) * 1000) / (seconds * 1000)));
}
export function validShow(s) {
  return (
    !!s &&
    typeof s.title === "string" && s.title.length >= 2 && s.title.length <= 40 &&
    typeof s.headline === "string" && s.headline.length <= 90 &&
    Array.isArray(s.parts) && s.parts.length >= 1 && s.parts.length <= 3 &&
    s.parts.every((x) => typeof x === "string" && x.length > 0 && x.length <= 600) &&
    [s.title_seconds, s.part_seconds, s.gap_seconds].every((n) => Number.isFinite(n) && n >= 0)
  );
}
export function validFrame(f) {
  if (f && ["news", "breaking"].includes(f.kind) && f.show)
    return typeof f.id === "string" && Number.isFinite(Date.parse(f.ends_at)) && Number.isFinite(Date.parse(f.started_at)) && validShow(f.show);
  return (
    f &&
    typeof f.id === "string" &&
    ["dashboard", "news", "breaking", "special", "replay"].includes(f.kind) &&
    Number.isFinite(Date.parse(f.ends_at)) &&
    Number.isFinite(Date.parse(f.started_at)) &&
    (!["news", "breaking", "special"].includes(f.kind) ||
      (typeof f.script?.headline === "string" &&
        f.script.headline.length <= (f.kind === "news" ? 65 : 90) &&
        typeof f.script.body === "string" &&
        f.script.body.length <= (f.kind === "news" ? 250 : 520)))
  );
}
export function hostState(now, { introUntil = 0, blinkAt = Infinity, reactionUntil = 0, reduced = false } = {}) {
  if (reduced) return "idle";
  if (now >= blinkAt && now < blinkAt + 180) return "blink";
  if (now < introUntil) return ["talk", "idle", "talkWide", "talk"][Math.floor(now / 240) % 4];
  // Hold reactions use the same aligned pose; no incompatible full-body swaps.
  return "idle";
}
export function randomBetween(min, max, rng = Math.random) {
  return min + rng() * Math.max(0, max - min);
}
export function previewState(now, phase = 0) {
  const stories = [
    {
      headline: "Протокол ожидания",
      body: "Транзакция подала жалобу на ожидание блокировки. Жалобу зарегистрировали в той же очереди. Теперь у неё есть официальный номер места.",
      program: "news",
      ticker: "САТИРА · изолированный тест",
    },
  ];
  const start = now - phase * 1000;
  return {
    server_time: new Date(now).toISOString(),
    version: 1,
    control: "running",
    settings: {
      page_seconds: 180,
      intro_seconds: 15,
      blink_min: 3,
      blink_max: 8,
      reaction_min: 60,
      reaction_max: 180,
      pose_min: 30,
      pose_max: 90,
    },
    current: {
      id: "dry-news",
      kind: "news",
      script: stories[0],
      started_at: new Date(start).toISOString(),
      ends_at: new Date(start + 900000).toISOString(),
      intro_until: new Date(start + 15000).toISOString(),
      duration: 900,
    },
  };
}
