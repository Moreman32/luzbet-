// Fixed labels only. No account IDs, error text, arguments, URLs or browser fingerprints.
const sampled = !globalThis.__lbReplay && Math.random() < 0.25;
const version = "2.9.0";
let page = "other", queue = [], timer, firstFlush, frame, send, loading = true, loadStart = 0;
const device = () => matchMedia("(max-width: 720px)").matches ? "mobile" : "desktop";
function record(m, l, value) {
  if (sampled && queue.length < 32 && Number.isFinite(value)) queue.push({m,l,v: Math.max(0, Math.round(value))});
}
export function measureRpc(name, ms, ok) {
  if (!name.startsWith("rpc_perf_")) record(ok ? "rpc" : "rpc_error",name,ms);
}
async function flush() {
  if (!queue.length || !send) return;
  const batch = queue;
  queue = [];
  try { await send({p_samples:batch,p_version:version,p_device:device()}); }
  catch { /* Lossy by design. Never retry telemetry on the game path. */ }
}
function fault() { if (send) record("js_error",page,1); }
export function monitor(callback, start = 0) {
  if (!sampled) return;
  clearInterval(timer);
  clearTimeout(firstFlush);
  loadStart = start;
  cancelAnimationFrame(frame);
  send = callback;
  if (!send) {
    removeEventListener("error",fault);
    removeEventListener("unhandledrejection",fault);
    queue = [];
    return;
  }
  addEventListener("error",fault);
  addEventListener("unhandledrejection",fault);
  timer = setInterval(flush, 45000);
}
export function screenReady(key, start, game) {
  if (!sampled || !send) return;
  page = key;
  record("route",page,performance.now()-start);
  if (loading) {
    loading = false;
    record("load",page,performance.now()-loadStart);
    const size = performance.getEntriesByType("resource").reduce((n,r)=>n+r.transferSize,0);
    record("kb",page,size/1024);
    firstFlush=setTimeout(flush,8000);
  }
  cancelAnimationFrame(frame);
  if (!game || document.hidden) return;
  let frames=0, first;
  function tick(t) {
    if (document.hidden || !send || page!==key) return;
    first ??= t;
    if (t-first>=2000) return record("fps",key,1000*frames/(t-first));
    frames++;
    frame=requestAnimationFrame(tick);
  }
  frame=requestAnimationFrame(tick);
}
