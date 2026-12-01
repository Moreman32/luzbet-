import { SUPABASE_URL, SUPABASE_KEY } from "../assets/js/config.js?v=2.3.8";
import { sb, login, logout } from "../assets/js/api.js?v=2.3.8";
// Открыли по http:// — переходим на https:// (иначе браузер отключает crypto.randomUUID и прочее).
if (location.protocol === "http:" && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) location.replace("https://" + location.host + location.pathname + location.search + location.hash);
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));
export { SUPABASE_URL, SUPABASE_KEY };
export const officeRequested = new URLSearchParams(location.search).get("office") === "private";
export const tvAuth = officeRequested ? sb : null;
const deviceKey = "luzbet-tv-device",
  installKey = "luzbet-tv-installation";
let connection = null;
export function deviceToken() {
  if (!officeRequested) return null;
  try {
    return localStorage.getItem(deviceKey) || null;
  } catch {
    return null;
  }
}
export function forgetDevice() {
  try {
    localStorage.removeItem(deviceKey);
  } catch {}
  window.dispatchEvent(new Event("tv-office-auth-lost"));
}
// Retained only for old installations; the ordinary TV flow never asks for this value.
export function registerDevice(token) {
  if (!/^[a-f0-9]{64}$/.test(token)) throw Error("Неверный доступ телевизора");
  localStorage.setItem(deviceKey, token);
  location.reload();
}
if (tvAuth)
  tvAuth.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_OUT") forgetDevice();
    else if (!session) window.dispatchEvent(new Event("tv-office-auth-lost"));
  });
export function ensureOfficeConnection() {
  if (!officeRequested || deviceToken()) return Promise.resolve();
  if (connection) return connection;
  connection = new Promise((resolve) => {
    const panel = document.createElement("section");
    panel.className = "tv-connect";
    panel.setAttribute("aria-label", "Вход в офисный телевизор");
    document.body.append(panel);
    let retry = null,
      working = false,
      officeSignedIn = false;
    const el = (tag, text) => {
      const n = document.createElement(tag);
      if (text) n.textContent = text;
      return n;
    };
    function header(text = "Войти в LuzBet TV") {
      panel.replaceChildren(el("h2", text));
    }
    // Вход телевизора по одному паролю (задаётся в пульте). Аккаунт LuzBet на телевизоре не нужен.
    function loginForm(message = "Введите пароль телевизора один раз — браузер запомнит подключение.") {
      header("LuzBet TV");
      const note = el("p", message),
        form = el("form"),
        pass = el("input"),
        button = el("button", "Включить эфир");
      pass.type = "password";
      pass.autocomplete = "current-password";
      pass.placeholder = "Пароль телевизора";
      pass.setAttribute("aria-label", "Пароль телевизора");
      form.append(pass, button);
      panel.append(note, form);
      setTimeout(() => pass.focus(), 50);
      form.onsubmit = async (e) => {
        e.preventDefault();
        button.disabled = true;
        try {
          let installation = localStorage.getItem(installKey);
          if (!installation) {
            installation = newId();
            localStorage.setItem(installKey, installation);
          }
          const res = await fetch(SUPABASE_URL + "/functions/v1/tv-show", {
            method: "POST",
            headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY },
            body: JSON.stringify({ action: "tv_login", payload: { password: pass.value, installation_id: installation } }),
            cache: "no-store",
            signal: AbortSignal.timeout(12000),
          });
          const body = await res.json().catch(() => ({}));
          if (!res.ok || !/^[a-f0-9]{64}$/.test(body.token || ""))
            throw Error(body.error === "too_many_attempts" ? "Слишком много попыток. Подождите 10 минут." : body.error === "invalid_password" ? "Неверный пароль." : "Сервер недоступен, попробуйте ещё раз.");
          localStorage.setItem(deviceKey, body.token);
          location.reload();
        } catch (err) {
          note.textContent = err.message;
          pass.value = "";
        } finally {
          button.disabled = false;
        }
      };
    }
    function denied(message) {
      header("Офисный доступ недоступен");
      const button = el("button", "Ввести пароль");
      button.onclick = () => loginForm();
      panel.append(el("p", message), button);
    }
    async function connect() {
      if (working) return;
      working = true;
      clearTimeout(retry);
      try {
        const { data } = await tvAuth.auth.getSession();
        if (!data.session) {
          loginForm();
          return;
        }
        header("Подключаем телевизор…");
        panel.append(el("p", "Проверяем доступ LuzBet. Это займёт несколько секунд."));
        let installation = localStorage.getItem(installKey);
        if (!installation) {
          installation = newId();
          localStorage.setItem(installKey, installation);
        }
        const res = await fetch(SUPABASE_URL + "/functions/v1/tv-broadcast", {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY, Authorization: "Bearer " + data.session.access_token },
          body: JSON.stringify({ action: "connect", payload: { installation_id: installation, device_token: deviceToken() } }),
          cache: "no-store",
          signal: AbortSignal.timeout(12000),
        });
        const body = await res.json();
        if (!res.ok) {
          if (body.error === "mfa_required") {
            header("Подтвердите вход");
            const { mfaCard } = await import("../assets/js/views/mfa.js?v=2.3.8");
            panel.append(await mfaCard(() => void connect()));
            return;
          }
          if (["not_authenticated", "unauthorized"].includes(body.error)) {
            await logout();
            loginForm("Сессия закончилась. Войдите снова.");
            return;
          }
          if (["office_forbidden", "device_revoked", "device_limit", "forbidden"].includes(body.error)) {
            denied(
              body.error === "device_revoked"
                ? "Доступ этого телевизора отозван администратором."
                : "У аккаунта нет действующего разрешения на офисный телевизор. Обратитесь к администратору.",
            );
            return;
          }
          throw Error("Сервер временно недоступен");
        }
        if (!/^[a-f0-9]{64}$/.test(body.token)) throw Error("Некорректный ответ подключения");
        localStorage.setItem(deviceKey, body.token);
        // A fresh kiosk login is exchanged for restricted TV access. Do not keep an admin JWT/refresh token on the TV.
        if (officeSignedIn) {
          await tvAuth.auth.stopAutoRefresh();
          localStorage.removeItem("luzbet2-auth");
          location.reload();
          return;
        }
        panel.remove();
        connection = null;
        window.dispatchEvent(new Event("tv-office-ready"));
        resolve();
      } catch {
        header("Восстанавливаем подключение…");
        panel.append(el("p", "Телевизор подключится автоматически, когда появится сеть."));
        retry = setTimeout(connect, 10000);
      } finally {
        working = false;
      }
    }
    void connect();
  });
  return connection;
}
