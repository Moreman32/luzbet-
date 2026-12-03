// Повтор крупного раунда для Breaking News: схема сохранённого итога, анимируется по кругу.
// Игровая логика не пересчитывается — рисуются только поля, которые сервер сохранил в раунде.
const NS = "http://www.w3.org/2000/svg";
const money = (n) => Math.abs(Math.round(Number(n) || 0)).toLocaleString("ru-RU").replace(/,/g, " ");
const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const SLOT = ["🍒", "🍋", "🔔", "⭐", "💎", "7️⃣", "🐾", "🍀", "👑", "🐟"];

function el(tag, attrs = {}, text) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  if (text !== undefined) n.textContent = String(text);
  return n;
}
const ease = (p) => 1 - Math.pow(1 - Math.min(1, Math.max(0, p)), 3);

// opts.once: анимация один раз, начиная с момента opts.startAt (время сервера, мс); итоговые цифры
// открываются только после анимации. Используется в «Ставке ведущего».
export function drawReplay(box, r, now = Date.now, opts = {}) {
  box.className = "sr" + (opts.once ? " sr-live" : "");
  const head = document.createElement("div");
  head.className = "sr-head";
  head.textContent = opts.head || "ПОВТОР РАУНДА · " + (r.game_name || "LuzBet");
  const svg = el("svg", { viewBox: "0 0 600 200", role: "img", "aria-label": "Схема итога раунда" });
  const stats = document.createElement("div");
  stats.className = "sr-stats";
  const net = Number(r.net) || 0;
  for (const [k, v, cls] of [
    ["Ставка", money(r.bet) + " ЛК", ""],
    ["Выплата", money(r.payout) + " ЛК", ""],
    ["Итог", (net >= 0 ? "+" : "−") + money(net) + " ЛК", net >= 0 ? "up" : "down"],
    ["Множитель", "×" + (Number(r.multiplier) || 0).toLocaleString("ru-RU"), ""],
  ]) {
    const d = document.createElement("div");
    d.className = cls;
    d.innerHTML = "<span></span><b></b>";
    d.querySelector("span").textContent = k;
    d.querySelector("b").textContent = v;
    stats.append(d);
  }
  box.replaceChildren(head, svg, stats);
  const scene = build(svg, r, opts);
  const start = opts.once ? Number(opts.startAt) || now() : now();
  const tick = () => {
    if (!box.isConnected) return;
    if (opts.once) {
      const p = Math.max(0, Math.min(1, (now() - start) / 5000));
      scene(p);
      stats.classList.toggle("sr-hidden", p < 1);
      if (p < 1) requestAnimationFrame(tick);
      return;
    }
    const t = ((now() - start) % 16000) / 1000; // цикл 16 с: 5 с анимации, затем пауза на итоге
    scene(Math.min(1, t / 5));
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function build(svg, r, opts = {}) {
  const d = r.detail || {};
  const add = (tag, a, t) => svg.appendChild(el(tag, a, t));
  const big = (x, y, t, size = 54, fill = "#f4e3bd") => add("text", { x, y, "text-anchor": "middle", "font-size": size, "font-weight": 800, fill }, t);
  switch (r.game) {
    case "roulette": {
      const n = Number(d.number) || 0;
      const color = n === 0 ? "#1f8a4c" : RED.has(n) ? "#b3283a" : "#1b1f2a";
      add("circle", { cx: 300, cy: 100, r: 92, fill: "#3a2614", stroke: "#d9b46b", "stroke-width": 6 });
      const ring = add("g", {});
      for (let i = 0; i < 37; i++) {
        const a = (i / 37) * Math.PI * 2;
        ring.appendChild(el("line", { x1: 300 + Math.cos(a) * 60, y1: 100 + Math.sin(a) * 60, x2: 300 + Math.cos(a) * 88, y2: 100 + Math.sin(a) * 88, stroke: i % 2 ? "#b3283a" : "#1b1f2a", "stroke-width": 9 }));
      }
      const disk = add("circle", { cx: 300, cy: 100, r: 52, fill: color, stroke: "#d9b46b", "stroke-width": 3 });
      const num = big(300, 120, "", 56, "#fff");
      return (p) => {
        ring.setAttribute("transform", `rotate(${(1 - ease(p)) * 1080} 300 100)`);
        const spin = p < 1 ? Math.floor(p * 40) % 37 : n;
        num.textContent = String(p < 1 ? spin : n);
        disk.setAttribute("fill", p < 1 ? "#2a3446" : color);
      };
    }
    case "crash": {
      const target = Number(d.crash) || Number(r.multiplier) || 1;
      add("path", { d: "M60 180 H560 M60 180 V20", stroke: "#6d7f96", "stroke-width": 3, fill: "none" });
      const auto = Number(d.auto) || 0;
      // В прямом эфире масштаб не зависит от точки краха, иначе по графику видно исход до анимации.
      const top = opts.once ? Math.max(4, auto * 2) : Math.max(1.2, target);
      const yOf = (mm) => 180 - Math.min(150, (Math.log(mm) / Math.log(top)) * 150);
      if (auto > 1) {
        // Автовыход игрока: пунктир на его уровне — видно, успел ли он выйти до краша.
        const ay = yOf(auto);
        add("line", { x1: 60, y1: ay, x2: 560, y2: ay, stroke: "#7be0a3", "stroke-width": 2, "stroke-dasharray": "8 6", opacity: 0.8 });
        add("text", { x: 556, y: ay - 8, "text-anchor": "end", "font-size": 18, "font-weight": 700, fill: "#7be0a3" }, "выход ×" + auto.toLocaleString("ru-RU"));
      }
      const line = add("path", { d: "", stroke: "#ffcf6e", "stroke-width": 6, fill: "none", "stroke-linecap": "round" });
      const rocket = add("text", { "font-size": 34, "text-anchor": "middle" }, "🚀");
      const val = big(150, 60, "", 46);
      const cash = Number(r.multiplier) || 0;
      return (p) => {
        const m = 1 + (target - 1) * ease(p);
        const pts = [];
        for (let i = 0; i <= 40; i++) {
          const q = (i / 40) * ease(p);
          const mm = 1 + (target - 1) * q;
          pts.push([60 + 480 * q, yOf(mm)]);
        }
        line.setAttribute("d", "M" + pts.map((x) => x.join(" ")).join(" L"));
        const last = pts[pts.length - 1];
        rocket.setAttribute("x", last[0]);
        rocket.setAttribute("y", last[1] - 6);
        rocket.textContent = p >= 1 ? "💥" : "🚀";
        val.textContent = "×" + m.toFixed(2);
        val.setAttribute("fill", p >= 1 ? (cash > 0 ? "#7be0a3" : "#ff7b86") : "#f4e3bd");
      };
    }
    case "dice": {
      const roll = (Number(d.roll) || 0) / 100;
      const chance = Number(d.chance) || 50;
      const over = d.direction === "over";
      const target = over ? 100 - chance : chance;
      add("rect", { x: 60, y: 120, width: 480, height: 18, rx: 9, fill: "#2a3446" });
      add("rect", { x: over ? 60 + 4.8 * target : 60, y: 120, width: 4.8 * (over ? 100 - target : target), height: 18, rx: 9, fill: "#2f8f5b" });
      const mark = add("text", { y: 112, "font-size": 30, "text-anchor": "middle" }, "🎲");
      const val = big(300, 80, "", 58);
      add("text", { x: 300, y: 175, "text-anchor": "middle", "font-size": 22, fill: "#b9c5d4" }, (over ? "Больше " : "Меньше ") + target.toFixed(0));
      return (p) => {
        const v = p < 1 ? Math.random() * 100 : roll;
        val.textContent = v.toFixed(2);
        mark.setAttribute("x", 60 + 4.8 * (p < 1 ? roll * ease(p) : roll));
        val.setAttribute("fill", p >= 1 ? (d.won ? "#7be0a3" : "#ff7b86") : "#f4e3bd");
      };
    }
    case "blackjack": {
      const card = (x, label) => {
        add("rect", { x, y: 30, width: 200, height: 140, rx: 14, fill: "#f7f1e1", stroke: "#d9b46b", "stroke-width": 4 });
        add("text", { x: x + 100, y: 62, "text-anchor": "middle", "font-size": 20, "font-weight": 700, fill: "#5b4a2a" }, label);
      };
      card(70, "ИГРОК");
      card(330, "ДИЛЕР");
      const a = big(170, 140, "", 60, "#1b1f2a"), b = big(430, 140, "", 60, "#1b1f2a");
      const res = { bust: "ПЕРЕБОР", win: "ПОБЕДА", blackjack: "БЛЭКДЖЕК", lose: "ДИЛЕР СИЛЬНЕЕ", push: "НИЧЬЯ" }[d.result] || "";
      const tag = big(300, 196, "", 24, "#ffcf6e");
      return (p) => {
        a.textContent = String(Math.round((Number(d.player) || 0) * ease(p)));
        b.textContent = String(Math.round((Number(d.dealer) || 0) * ease(Math.max(0, p * 1.3 - 0.3))));
        tag.textContent = p >= 1 ? res + (d.doubled ? " · С УДВОЕНИЕМ" : "") : "";
      };
    }
    case "plinko": {
      const path = Array.isArray(d.path) ? d.path.slice(0, 16) : [];
      const rows = Math.max(1, path.length);
      for (let y = 0; y < rows; y++) for (let x = 0; x <= y; x++) add("circle", { cx: 300 + (x - y / 2) * 30, cy: 14 + y * (150 / rows), r: 3.5, fill: "#8ea3bb" });
      const ball = add("circle", { r: 9, fill: "#ffcf6e" });
      const val = big(520, 110, "", 40);
      return (p) => {
        const k = p * rows;
        const i = Math.min(rows - 1, Math.floor(k));
        let off = 0;
        for (let j = 0; j < i; j++) off += path[j] ? 0.5 : -0.5;
        const frac = k - i;
        const x = 300 + (off + (path[i] ? 0.5 : -0.5) * frac) * 30;
        ball.setAttribute("cx", x);
        ball.setAttribute("cy", 14 + k * (150 / rows));
        val.textContent = p >= 1 ? "×" + (Number(d.multiplier) || 0) : "";
      };
    }
    case "mines": {
      const opened = Number(d.opened) || 0;
      const cells = [];
      for (let i = 0; i < 25; i++) cells.push(add("rect", { x: 190 + (i % 5) * 44, y: 8 + Math.floor(i / 5) * 38, width: 38, height: 32, rx: 6, fill: "#2a3446" }));
      const boom = add("text", { x: 300, y: 120, "text-anchor": "middle", "font-size": 70, opacity: 0 }, "💥");
      return (p) => {
        const n = Math.floor(opened * ease(p));
        cells.forEach((c, i) => c.setAttribute("fill", i < n ? "#2f8f5b" : "#2a3446"));
        boom.setAttribute("opacity", d.boom && p >= 1 ? 1 : 0);
      };
    }
    case "horse": {
      const order = [];
      const winner = Number(d.winner);
      const picks = new Set((d.picks || []).map(Number));
      const lanes = [];
      for (let i = 0; i < 8; i++) {
        add("line", { x1: 40, y1: 14 + i * 23, x2: 560, y2: 14 + i * 23, stroke: "#3a4a60", "stroke-dasharray": "6 6" });
        lanes.push(add("text", { y: 20 + i * 23, "font-size": 20 }, picks.has(i) ? "🏇" : "🐎"));
        order.push(0.55 + Math.random() * 0.35);
      }
      add("line", { x1: 560, y1: 0, x2: 560, y2: 190, stroke: "#ffcf6e", "stroke-width": 3 });
      // Победитель стартует медленнее и обгоняет на финише — по ходу забега исход не угадать.
      const pace = order.map(() => 0.6 + Math.random() * 0.8);
      return (p) =>
        lanes.forEach((l, i) => l.setAttribute("x", 40 + 500 * (i === winner ? Math.pow(p, 1.8) : order[i] * Math.pow(p, pace[i] * 0.7))));
    }
    case "higher_lower": {
      const wins = Number(d.wins) || 0;
      const cards = [];
      for (let i = 0; i <= Math.min(6, wins); i++) cards.push(add("rect", { x: 80 + i * 66, y: 40, width: 56, height: 84, rx: 8, fill: "#f7f1e1", stroke: "#d9b46b", "stroke-width": 3, opacity: 0 }));
      const val = big(300, 180, "", 34);
      return (p) => {
        cards.forEach((c, i) => c.setAttribute("opacity", ease(p) * cards.length > i ? 1 : 0));
        val.textContent = "Угадано подряд: " + Math.round(wins * ease(p));
      };
    }
    case "businka_slots": {
      const w = Array.isArray(d.window) ? d.window : [];
      const cells = [];
      for (let i = 0; i < 15; i++) cells.push(add("text", { x: 120 + (i % 5) * 90, y: 52 + Math.floor(i / 5) * 58, "text-anchor": "middle", "font-size": 40 }, ""));
      return (p) =>
        cells.forEach((c, i) => {
          const col = i % 5;
          const stopped = p >= 0.35 + col * 0.13;
          c.textContent = SLOT[(stopped ? Number(w[i]) || 0 : Math.floor(Math.random() * 10)) % SLOT.length];
        });
    }
    default: {
      const val = big(300, 120, "", 64);
      return (p) => (val.textContent = (r.net >= 0 ? "+" : "−") + money(Math.abs(r.net) * ease(p)));
    }
  }
}
