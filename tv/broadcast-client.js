import { SUPABASE_URL, SUPABASE_KEY, officeRequested, deviceToken, forgetDevice, ensureOfficeConnection } from "./office-auth.js?v=6";
import { CLIENT_VERSION, validFrame, dashboardPosition, hostState, randomBetween, previewState } from "./broadcast-model.mjs?v=4";
export async function broadcastRequest(action, payload = {}, token = deviceToken()) {
  const res = await fetch(SUPABASE_URL + "/functions/v1/tv-broadcast", {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY, ...(token ? { Authorization: "Bearer " + token } : {}) },
    body: JSON.stringify({ action, payload }),
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  const data = await res.json();
  if (!res.ok) {
    if (token && data.error === "device_forbidden") forgetDevice();
    throw Error(data.error || "broadcast_unavailable");
  }
  return data;
}
export function startBroadcast({ render, dashboard, unavailable, diagnostic, validate, dryRun = false }) {
  let state = null,
    offset = 0,
    lastSuccess = 0,
    failures = 0,
    busy = false,
    stopped = false,
    timer = null,
    blinkAt = 0,
    blinkStart = Infinity,
    reactionAt = Infinity,
    reactionUntil = 0,
    poseAt = 0,
    poseUntil = 0,
    painted = "",
    readyId = null,
    lastPollAt = 0;
  const boot = Date.now();
  let dryAnchor = boot,
    dryStart = boot,
    dryBreakingAt = 0,
    drySaved = null,
    dryFrame = null,
    speed = 1;
  const now = () => Date.now() + offset;
  function accept(data) {
    offset = Date.parse(data.server_time) - Date.now();
    state = data;
    lastSuccess = Date.now();
    failures = 0;
    if (data.current && !validFrame(data.current)) throw Error("invalid_broadcast_frame");
    if (data.current?.kind === "dashboard") {
      const seconds = data.current.page_seconds || data.settings.page_seconds;
      dashboard(dashboardPosition(data.current, now(), seconds), seconds);
    }
    const key = [data.current?.id, data.control, data.current?.resumed].join(":");
    if (key !== painted) {
      painted = key;
      readyId = null;
      if (data.current)
        Promise.resolve(render(data.current, data))
          .then((ok) => {
            if (ok !== false && state?.current?.id === data.current.id) readyId = data.current.id;
            else if (ok === false) painted = "";
          })
          .catch(() => {
            painted = "";
            unavailable("Ошибка ресурсов. Статистика продолжается.");
          });
      else unavailable(data.control === "maintenance" ? "Техническое обслуживание" : "Эфир остановлен. Статистика доступна.");
      blinkAt = now() + randomBetween(3, 8) * 1000;
      reactionAt = now() + randomBetween(60, 180) * 1000;
      poseAt = now() + randomBetween(30, 90) * 1000;
    }
    diagnostic({ connected: true, version: CLIENT_VERSION, control: data.control, uptime: Math.floor((Date.now() - boot) / 1000) });
  }
  function drySnapshot() {
    const t = dryAnchor + (Date.now() - dryStart) * speed;
    const s = previewState(t, Math.max(0, (t - boot) / 1000));
    if (!dryFrame) dryFrame = s.current;
    if (t >= Date.parse(dryFrame.ends_at)) {
      if (drySaved) {
        dryFrame = {
          ...drySaved,
          ends_at: new Date(t + drySaved.remaining * 1000).toISOString(),
          segment_started_at: new Date(t).toISOString(),
          resumed: true,
        };
        drySaved = null;
      } else if (dryFrame.kind === "news")
        dryFrame = {
          id: "dry-dashboard-" + t,
          kind: "dashboard",
          started_at: new Date(t).toISOString(),
          ends_at: new Date(t + 600000).toISOString(),
          duration: 600,
        };
      else
        dryFrame = {
          ...s.current,
          id: "dry-news-" + t,
          started_at: new Date(t).toISOString(),
          ends_at: new Date(t + 900000).toISOString(),
          intro_until: new Date(t + 15000).toISOString(),
        };
    }
    if (dryBreakingAt) {
      if (!drySaved) {
        drySaved = {
          ...dryFrame,
          remaining: Math.max(1, (Date.parse(dryFrame.ends_at) - t) / 1000),
          page: dryFrame.kind === "dashboard" ? dashboardPosition(dryFrame, t, 180) : 0,
          page_offset:
            dryFrame.kind === "dashboard"
              ? Math.floor((t - Date.parse(dryFrame.segment_started_at || dryFrame.started_at)) / 1000 + (dryFrame.page_offset || 0)) % 180
              : 0,
        };
        dryFrame = {
          ...s.current,
          id: "dry-breaking-" + t,
          kind: "breaking",
          started_at: new Date(t).toISOString(),
          ends_at: new Date(t + 90000).toISOString(),
          intro_until: new Date(t + 15000).toISOString(),
          script: {
            headline: "Министерство блокировок объявило антракт",
            body: "Это вымышленная сатирическая молния для проверки возврата. Основной выпуск сохранён вместе с оставшимся временем.",
            program: "breaking",
            ticker: "ТЕСТ · САТИРА · вне эфира",
          },
          duration: 90,
        };
      }
      dryBreakingAt = 0;
    }
    s.current = dryFrame;
    s.server_time = new Date(t).toISOString();
    return s;
  }
  async function poll() {
    if (stopped || busy) return;
    busy = true;
    try {
      if (!dryRun && officeRequested && !deviceToken()) await ensureOfficeConnection();
      if (dryRun) accept(drySnapshot());
      else {
        accept(
          await broadcastRequest(deviceToken() ? "heartbeat" : "snapshot", {
            current_id: readyId,
            visible: document.visibilityState === "visible" && state?.control === "running",
            client_version: CLIENT_VERSION,
            uptime_seconds: Math.floor((Date.now() - boot) / 1000),
            resolution: innerWidth + "×" + innerHeight,
          }),
        );
        if (validate) await validate(state);
      }
    } catch {
      if (officeRequested && !deviceToken()) void ensureOfficeConnection();
      failures++;
      readyId = null;
      unavailable(
        officeRequested && !deviceToken()
          ? "Подключите телевизор в разделе «Эфир → Телевизоры»."
          : "Восстанавливаем соединение. Показываем доступную статистику.",
      );
      painted = "";
      diagnostic({ connected: false, version: CLIENT_VERSION, failures, uptime: Math.floor((Date.now() - boot) / 1000) });
    } finally {
      busy = false;
      if (!stopped) timer = setTimeout(poll, dryRun ? 250 : Math.min(60000, 10000 * 2 ** Math.min(failures, 3)) + Math.random() * 500);
    }
  }
  function tick() {
    if (!state || Date.now() - lastSuccess > 25000) {
      if (lastSuccess && Date.now() - lastSuccess > 25000) {
        readyId = null;
        unavailable("Нет связи с сервером. Статистика может быть устаревшей.");
      }
      return;
    }
    if (state.control !== "running") return;
    if (state.current?.kind === "dashboard")
      dashboard(
        dashboardPosition(state.current, now(), state.current.page_seconds || state.settings.page_seconds),
        state.current.page_seconds || state.settings.page_seconds,
      );
    // Кадр закончился — сразу спрашиваем сервер о следующем, без заглушек на экране.
    if (!failures && now() > Date.parse(state.current?.ends_at) + 800 && !busy && Date.now() - lastPollAt > 3000) {
      lastPollAt = Date.now();
      clearTimeout(timer);
      void poll();
    }
  }
  function animation() {
    const t = now(),
      s = state?.settings || {};
    if (t >= blinkAt) {
      blinkStart = t;
      blinkAt = t + randomBetween(s.blink_min || 3, s.blink_max || 8) * 1000;
    }
    if (t > reactionAt) {
      reactionUntil = t + randomBetween(2, 6) * 1000;
      reactionAt = t + randomBetween(s.reaction_min || 60, s.reaction_max || 180) * 1000;
    }
    if (t > poseAt) {
      poseUntil = t + randomBetween(2, 6) * 1000;
      poseAt = t + randomBetween(s.pose_min || 30, s.pose_max || 90) * 1000;
    }
    const intro = Date.parse(state?.current?.intro_until) || 0;
    // Mouth motion is limited to the initial introduction. Hold reactions stay still.
    return {
      state: hostState(t, { introUntil: intro, blinkAt: blinkStart, reduced: matchMedia("(prefers-reduced-motion: reduce)").matches }),
      pose: poseUntil > t ? "aside" : reactionUntil > t ? "reaction" : "normal",
      intro: t < intro,
    };
  }
  const wake = () => {
    clearTimeout(timer);
    void poll();
  };
  const lost = () => {
    readyId = null;
    painted = "";
    unavailable("Офисная сессия недействительна. Доступна публичная статистика.");
  };
  window.addEventListener("tv-office-ready", wake);
  window.addEventListener("online", wake);
  window.addEventListener("tv-office-auth-lost", lost);
  document.addEventListener("visibilitychange", wake);
  void poll();
  return {
    tick,
    animation,
    serverNow: now,
    invalidate(message) {
      readyId = null;
      painted = "";
      unavailable(message);
    },
    breakTest() {
      if (dryRun) dryBreakingAt = 1;
    },
    speedTest(value) {
      if (dryRun) {
        dryAnchor = dryAnchor + (Date.now() - dryStart) * speed;
        dryStart = Date.now();
        speed = value === 60 ? 60 : 1;
      }
    },
    diagnostics: () => ({ version: CLIENT_VERSION, connected: !!lastSuccess && failures === 0, failures, uptime: Math.floor((Date.now() - boot) / 1000) }),
    stop() {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener("tv-office-ready", wake);
      window.removeEventListener("online", wake);
      window.removeEventListener("tv-office-auth-lost", lost);
      document.removeEventListener("visibilitychange", wake);
    },
  };
}
