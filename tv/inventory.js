// The server includes the number only during its office-only 30-second window.
let timer;
export function showInventory(value, office, now = Date.now()) {
  clearTimeout(timer);
  let el = document.getElementById('tvInventory');
  const remaining = Date.parse(value?.until) - now;
  if (!office || !/^\d{4}$/.test(value?.code || '') || !(remaining > 0) || remaining > 30000) { el?.remove(); return; }
  if (!el) {
    el = document.createElement('aside'); el.id = 'tvInventory';
    Object.assign(el.style, { position: 'absolute', top: '100px', right: '42px', padding: '16px 22px', borderRadius: '10px', background: '#111b2dec', color: '#f5d28d', font: '24px monospace', zIndex: '80' });
    (document.getElementById('screen') || document.body).append(el);
  }
  el.textContent = 'Инв. № ' + value.code;
  timer = setTimeout(() => el.remove(), remaining);
}
window.addEventListener('tv-office-auth-lost', () => { clearTimeout(timer); document.getElementById('tvInventory')?.remove(); });
