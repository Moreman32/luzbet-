// Mock-data visual snapshots. Requires npm install, then: npm run test:eggs:visual
// No real user names, tokens, or TV feed are used.
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
const out = new URL("./screenshots/", import.meta.url);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless:true });
const page = await browser.newPage({ viewport:{width:1360,height:840},deviceScaleFactor:1 });
const css = `
*{box-sizing:border-box}body{margin:0;background:#11141b;color:#f7efdc;font-family:Arial,sans-serif}
main{width:100%;height:100vh;padding:48px 80px}.brand{color:#eec676;font-size:26px;font-weight:900;letter-spacing:3px}
h1{font-size:52px;margin:18px 0 24px}h2{font-size:27px;margin:0 0 18px}.muted{color:#b5b6b9}
.card{background:#1b222a;border:1px solid #534631;border-radius:20px;padding:24px;margin:15px 0}
.grid{display:grid;grid-template-columns:repeat(2,1fr);gap:18px}.item{background:#212936;border-radius:12px;padding:18px;margin:10px 0;display:flex;justify-content:space-between}
.gold{color:#f3cd7e}.pill{border:1px solid #876d3b;border-radius:20px;padding:7px 12px;color:#edc470}
.progress{background:#414b54;border-radius:5px;height:12px;margin:22px 0;overflow:hidden}.progress i{display:block;width:46%;height:100%;background:#dfb663}
.tv{background:linear-gradient(130deg,#08101f,#272238);position:relative;padding:65px 70px;height:100vh}
.header{font-size:31px;color:#f6cb7e;font-weight:bold}.tv h1{font-size:60px}.tv table{width:100%;font-size:26px;border-collapse:collapse}.tv td{border-bottom:1px solid #556070;padding:22px 12px}
.banner{position:absolute;bottom:115px;left:8%;width:84%;padding:25px;border:2px solid #d5ab60;background:#131c2b;border-radius:14px;font-size:30px}
.ticker{position:absolute;bottom:0;left:0;right:0;background:#d9b469;color:#111;white-space:nowrap;padding:14px;font-size:22px}
a{color:#f0cb7e}b{color:#fff3d4}
`;
const scenes={
  "404":`<main><div class="brand">ЛУЗБЕТ · КОНТОРА</div><div class="card"><h1>404: строка не найдена</h1><h2>План запроса прилагается</h2><p class="muted">EXPLAIN: Seq Scan → Missing Relation → поиск <a>индекса</a> → 0 rows.</p><p><a>← Вернуться в реестр</a></p></div></main>`,
  "journal":`<main><div class="brand">ЛУЗБЕТ · ПРОФИЛЬ</div><h1>Журнал пасхалок</h1><div class="card"><h2>Найдено 6 из 26 · Младший раскопщик</h2><p>Заработано: <b>4 250 ЛК</b></p><div class="item"><b>✅ Хулиган базы данных · 04.12.2026</b><span class="gold">+500 ЛК</span></div><div class="item"><b>❔ ??? · средняя</b><span class="gold">1 000 ЛК</span></div><div class="item"><b>❔ ??? · сложная</b><span class="gold">1 500 ЛК</span></div><p>Секретное слово <span class="pill">Введите слово</span> <span class="pill">Проверить</span></p></div></main>`,
  "hunt":`<main><div class="brand">ЛУЗБЕТ · ОХОТА</div><h1>Пасхалки</h1><div class="card"><h2>Ваш прогресс: 6 из 26</h2><p class="muted">Премии за секреты сайта и редкие события</p><div class="progress"><i></i></div></div><div class="grid"><div class="card"><h2>Секреты сайта</h2><div class="item"><b>✅ Строка не найдена</b><span class="gold">+500 ЛК</span></div><div class="item"><b>🥚 Элита</b><span class="pill">1 000 ЛК</span></div><p class="muted">Подсказка: встречаются числа, которые понимают только избранные.</p></div><div class="card"><h2>Редкости в играх</h2><div class="item"><b>✨ Шарик пробил экран</b><span class="pill">1 000 ЛК</span></div><div class="item"><b>✨ Дилер ушёл на перекур</b><span class="pill">1 000 ЛК</span></div></div></div></main>`,
  "ranking":`<main><div class="brand">ЛУЗБЕТ · РЕЙТИНГ</div><h1>🥚 Археологи</h1><div class="card"><h2>Раскопки в реальном времени</h2>${[["🥇","Охотник №1",14,"Старший смотритель архива",12500],["🥈","Охотник №2",7,"Младший раскопщик",6500],["🥉","Охотник №3",0,"Без допуска к раскопкам",0]].map(x=>`<div class="item"><b>${x[0]} ${x[1]}</b><span>${x[2]} из 26 · ${x[3]} · <strong class="gold">${x[4].toLocaleString("ru-RU")} ЛК</strong></span></div>`).join("")}</div></main>`,
  "tv-banner":`<main class="tv"><div class="header">LUZBET TV · СЕГОДНЯ</div><h1>Новости конторы</h1><p class="muted">Все суммы виртуальные ЛК. Журнал аудита ведётся беспрерывно.</p><div class="banner">🥚 Кто-то из игроков нашёл пасхалку «Внимательный» <b style="float:right">+500 ЛК</b></div><div class="ticker">Слово дня для внимательных: ···　•　Курс ЛК стабилен　•　Бухгалтерия пересчитывает всё</div></main>`,
  "tv-archeologists":`<main class="tv"><div class="header">LUZBET TV · АНАЛИТИКА</div><h1>🏆 Археологи</h1><table><tr><td>Игрок 1</td><td>14 из 26</td><td>Старший смотритель архива</td><td>12 500 ЛК</td></tr><tr><td>Игрок 2</td><td>7 из 26</td><td>Младший раскопщик</td><td>6 500 ЛК</td></tr><tr><td>Игрок 3</td><td>0 из 26</td><td>Без допуска к раскопкам</td><td>0 ЛК</td></tr></table><div class="ticker">Все суммы — виртуальные ЛК　•　Результаты подтверждены архивом</div></main>`
};
try {
 for(const [name,markup] of Object.entries(scenes)){
   await page.setContent('<!doctype html><meta charset="utf-8"><style>'+css+'</style>'+markup);
   await page.screenshot({path:join(out.pathname,name+".png")});
   console.log("saved",name+".png");
 }
} finally { await browser.close(); }
