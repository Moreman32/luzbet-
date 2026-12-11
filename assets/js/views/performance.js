import { rpc } from "../api.js?v=2.9.1";
import { h, clear, fmt } from "../ui.js?v=2.9.1";

const metrics = {
  load:["До первого экрана","мс"], route:["Открытие раздела","мс"],
  rpc:["Запросы RPC","мс"], rpc_error:["Ошибки RPC","шт."],
  fps:["Частота кадров","FPS"], kb:["Загрузка ресурсов","КиБ"], js_error:["Ошибки JavaScript","шт."]
};
const sections={lobby:"Лобби",profile:"Профиль",admin:"Админка",shop:"Магазин",eggs:"Пасхалки",history:"История",rating:"Рейтинг",line:"Линия",office:"Контора",fairness:"Честность",other:"Другое",blackjack:"Блэкджек",roulette:"Рулетка",mines:"Мины",dice:"Кости",horse:"Скачки",slots:"Слоты",plinko:"Plinko",higher_lower:"Больше / меньше",crash:"Crash"};
const devices = {mobile:"Телефон",desktop:"Компьютер"};
export function renderPerformance(root) {
  const panel = h("section",{class:"card stack"});
  clear(root,panel);
  let hours=24, metric="load", report, revision=0;
  const periods = [[1,"Час"],[24,"Сутки"],[168,"Неделя"]];
  async function load() {
    const id=++revision;
    clear(panel,h("p",{class:"muted"},"Собираем показатели…"));
    try {
      const data=await rpc("rpc_perf_report",{p_hours:hours});
      if (id!==revision) return;
      report=data;
      draw();
    } catch (e) {
      if (id===revision) clear(panel,h("p",{class:"loss"},e.message),h("button",{class:"btn",onclick:load},"Повторить"));
    }
  }
  function draw() {
    const counts=metric.endsWith("error");
    const rows=report.rows.filter(x=>x.metric===metric).sort((a,b)=>counts?b.n-a.n:b.pct[1]-a.pct[1]);
    const values=Array.from({length:12},(_,i)=>{
      const x=report.trend.find(t=>t.metric===metric && t.bucket===11-i);
      return x ? Number(counts?x.n:x.mean) : null;
    });
    const peak=Math.max(1,...values);
    const unit=metrics[metric][1];
    const total=rows.reduce((n,x)=>n+Number(x.n),0);
    const bars=h("div",{class:"perf-bars"});
    values.forEach((v,i)=>{
      const end=(11-i)*hours*5;
      const title=(end+hours*5)+"–"+end+" мин назад · "+(v==null?"нет данных":v+" "+unit);
      bars.append(h("div",{title},h("span",{},v==null?"·":fmt(Math.round(v))),
        h("i",{style:{height:(v==null?0:Math.max(1,Math.round(v/peak*86)))+"px"}})));
    });
    const table=h("table",{class:"table"},h("thead",{},h("tr",{},["Раздел / RPC","Устройство","Версия","Замеры",...counts?[]:["Среднее","P50","P95","P99"]].map(t=>h("th",{},t)))),
      h("tbody",{},rows.slice(0,metric==="rpc"?10:100).map(x=>h("tr",{},
        [sections[x.label] || x.label,devices[x.device],x.version,x.n,...counts?[]:[x.mean,...x.pct]].map(v=>h("td",{},String(v)))))));
    clear(panel,
      h("div",{class:"row wrap perf-period"},h("h2",{},"Техническое состояние конторы"),h("div",{class:"spacer"}),
        periods.map(([n,t])=>h("button",{class:"btn sm "+(hours===n?"primary":"ghost"),onclick:()=>{hours=n;load();}},t)),
        h("button",{class:"btn sm",onclick:load},"Обновить")),
      h("p",{class:"muted"},"Выборка 25% открытий сайта. Показываем полученные замеры за выбранный период. Ошибки считаются отдельно. FPS измеряется в первые 2 секунды игры."),
      h("div",{class:"row wrap"},Object.entries(metrics).map(([m,[label]])=>h("button",{class:"btn sm "+(m===metric?"primary":"ghost"),onclick:()=>{metric=m;draw();}},label))),
      h("h3",{},metrics[metric][0]+" · "+unit+" · замеров "+fmt(total)),
      total?[bars,h("div",{class:"row between muted small"},"Начало периода",h("span",{},counts?"Количество по интервалам":"Среднее по интервалам"),h("span",{},"Сейчас")),
        h("div",{class:"muted small"},metric==="rpc"?"10 самых медленных групп по P95":"По устройствам и версиям"),
        h("div",{style:{overflowX:"auto"}},table)]:h("p",{class:"muted"},"За этот период данных пока нет."),
      h("h3",{},"Телевизоры сейчас"),
      report.tv.length ? report.tv.map(x=>h("div",{class:"row between"},h("b",{},x.name),
        h("span",{class:x.age!=null&&x.age<30?"win":"loss"},x.age==null?"Нет связи":"Последний сигнал "+fmt(x.age)+" с назад"),
        h("span",{class:"muted"},x.version||"—"))) : h("p",{class:"muted"},"Нет активных устройств."));
  }
  void load();
}
