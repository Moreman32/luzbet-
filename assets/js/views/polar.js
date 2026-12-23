import { h, clear, fmt, toast, head, betInput, send, key, settle, resultTag, errorToast,
  footnote, currentRules, activeRound } from "./game-kit.js?v=2.9.16";
import { rehearse } from "../north-secrets.js";
import { reducedMotion, sleep } from "../ui.js?v=2.9.1";

export const table = game => ({mount:(root,{app})=>mount(root,app,game)});
const ids = n => Array.from({length:n},(_,i)=>i);
const money = v => fmt(v)+" ЛК";
const numbers = list => list.map(n=>n+1).join(" · ");
const ship = () => h("svg:svg",{viewBox:"0 0 64 58","aria-hidden":"true"},
  h("svg:path",{d:"M15 35V19H25V6H30V19H39V35Z",fill:"#effaff"}),
  h("svg:path",{d:"M25 6H30V13H25Z M4 34H41L47 28H62L51 48H14Z",fill:"#fa9255"}),
  h("svg:path",{d:"M18 23H24V28H18Z M28 23H34V28H28Z M9 42H54L51 49H14Z",fill:"#103251"}),
  h("svg:path",{d:"M3 52Q10 48 17 52T31 52T45 52T59 52",stroke:"#85eeff",fill:"none","stroke-width":3}));

async function mount(root,app,game) {
  const radar=game==="radar", rules=await currentRules(game);
  if (!rules.id) throw new Error("Стол пока недоступен");
  let round=activeRound(app,game), busy=false, pool=[], shown=[], parcel=0;
  let plan=round?.state.plan.slice() || (radar?[0,2]:[0,1,2]);
  const active=()=>round?.status==="active";
  const bet=betInput({app,key:game,min:rules.minBet,max:rules.maxBet,onChange:()=>render()});
  if (active()) bet.set(round.bet,true);
  shown=round?.state.draws.slice()||[];
  const board=h("div",{class:radar?"ar-scope":"ar-sea"});
  const controls=h("div",{class:"ar-controls"});
  const info=h("div",{class:"ar-info","aria-live":"polite"});
  const prices=h("div",{class:"stack"});
  const actions=h("div",{class:"stack"});
  const result=h("div",{"aria-live":"polite"});
  const answer=h("small",{role:"status",class:"gold"});
  const practice=h("button",{class:"btn sm",onclick:()=>{ answer.textContent=rehearse(game,plan); }},"Проверить секретный план бесплатно");
  function button(label,fn,selected=false,disabled=false) {
    return h("button",{class:"btn"+(selected?" primary":""),disabled:busy||disabled,
      onclick:fn,"aria-pressed":String(selected)},label);
  }
  function change(fn) {
    if (busy) return;
    if (!active()) { round=null; shown=[]; clear(result); }
    clear(answer); fn(); render();
  }
  const percent=n=>n.toLocaleString("ru-RU",{maximumFractionDigits:2})+"%";
  const pad=h("div",{class:"ar-widths",role:"group","aria-label":"Ширина луча"});
  const zone=h("div",{class:"ar-zone"});
  const readout=h("div",{class:"ar-readout","aria-live":"polite"});
  if (radar) {
    // Keep button nodes mounted so keyboard focus survives a sector change.
    board.append(...ids(8).map(i=>{
      const a=i*Math.PI/4;
      return h("button",{class:"ar-sector","aria-label":"Начать с сектора "+(i+1),
        style:{left:50+38*Math.sin(a)+"%",top:50-38*Math.cos(a)+"%"},
        onclick:()=>change(()=>plan[0]=i)});
    }),h("b",{class:"ar-center"}));
    board.addEventListener("click",event=>{
      if(event.target!==board || busy) return;
      const rect=board.getBoundingClientRect();
      const x=event.clientX-rect.left-rect.width/2, y=event.clientY-rect.top-rect.height/2;
      if(Math.hypot(x,y)<rect.width*.1) return;
      change(()=>plan[0]=(Math.round(Math.atan2(x,-y)*4/Math.PI)+8)%8);
    });
    pad.append(...Object.keys(rules.pay100).map(Number).map(w=>h("button",{
      "aria-label":"Ширина "+w+" из 8",onclick:()=>change(()=>plan[1]=w)},w)));
    clear(controls,h("div",{class:"ar-label"},"Ширина луча",zone),pad,
      h("div",{class:"ar-scale"},"Уже · выше выплата за 3",h("span",{},"Шире · легче попасть")));
    info.removeAttribute("aria-live");
    clear(info,h("span",{},"Нажмите на круг, чтобы выбрать начало"),readout);
  }
  function scope() {
    const [start,width]=plan;
    const inside=i=>(i+8-start)%8<width;
    board.style.setProperty("--start",(45*start-22.5)+"deg");
    board.style.setProperty("--beam",45*width+"deg");
    board.querySelectorAll(".ar-sector").forEach((el,i)=>{
      const count=shown.filter(n=>n===i).length;
      el.disabled=busy;
      el.classList.toggle("lit",inside(i));
      el.classList.toggle("start",i===start);
      el.classList.toggle("ping",count>0);
      el.setAttribute("aria-pressed",String(inside(i)));
      clear(el,i+1,count?h("small",{},"•".repeat(count)):null);
    });
    const center=board.querySelector(".ar-center");
    clear(center,shown.length?shown.filter(inside).length+"/3":percent(width*12.5),
      h("small",{},shown.length?"попаданий":"на сигнал"));
    for(const el of pad.children) {
      el.disabled=busy;
      el.setAttribute("aria-pressed",String(Number(el.textContent)===width));
    }
    zone.textContent=width+" из 8";
    if(shown.length) clear(readout,"Сигналы",shown.map(n=>h("b",{class:inside(n)?"caught":"missed"},(n+1)+(inside(n)?" ✓":" ×"))));
    else clear(readout,"В луче ↻",h("b",{},numbers(ids(width).map(i=>(start+i)%8))));
  }
  function fleet() {
    const live=active(), rates=round?.state.rates;
    const bank=round?.state.pool?.length===4;
    clear(board,ids(5).map(i=>{
      const frozen=shown.includes(i), cargo=plan.flatMap((n,j)=>n===i?[j+1]:[]);
      const linked=pool.includes(i);
      return h("button",{class:["ar-ship",frozen&&"ice",linked&&"tow",cargo.length&&"loaded"],
        disabled:busy||(live&&(frozen||(!linked&&pool.length===2))),
        "aria-label":"Корабль "+(i+1)+", посылок "+cargo.length+(frozen?", во льдах":""),
        "aria-pressed":String(live?linked:plan[parcel]===i),
        onclick:()=>change(()=>{
          if (live) pool=linked?pool.filter(n=>n!==i):[...pool,i];
          else { plan[parcel]=i; parcel=(parcel+1)%3; }
        })},h("b",{},"№"+(i+1)),h("div",{class:"ar-cargo"},cargo.map(n=>h("i",{},n))),ship(),
        h("strong",{},frozen?"❄":live?fmt(Math.floor(round.bet*rates[i]/100)):bank?"—":linked?"⚓":""));
    }));
    if (live) {
      info.textContent="№"+(shown[0]+1)+" во льдах. Выберите пару для сцепки или идите поодиночке.";
      clear(controls,button("Сбросить сцепку",()=>change(()=>pool=[]),false,!pool.length));
    } else {
      info.textContent=bank?"Выплата зафиксирована до второго удара":shown.length?"Во льдах · "+numbers(shown):"Выберите посылку, затем корабль";
      clear(controls,ids(3).map(i=>button("📦 "+(i+1),()=>change(()=>parcel=i),parcel===i)));
    }
  }
  function render() {
    const live=active(), amount=live?round.bet:bet.get();
    bet.disable(busy||live);
    practice.disabled=busy||live;
    board.classList.toggle("running",busy);
    if (radar) scope(); else fleet();
    if (live) {
      const rates=round.state.rates, open=ids(5).filter(i=>rates[i]!=null);
      const average=list=>Math.floor(amount*list.reduce((s,i)=>s+rates[i],0)/(100*list.length));
      clear(prices,h("b",{},"Второй удар · по 25% на корабль"),
        h("small",{},"Если лёд ударит по одному из двух сцепленных кораблей, вы получите среднюю выплату пары."),
        open.map(i=>h("div",{class:"row"+(pool.includes(i)?" gold":"")},"Лёд у №"+(i+1),
          h("span",{class:"spacer"}),h("b",{},money(average(pool.length===2&&pool.includes(i)?pool:[i]))))));
      clear(actions,button(pool.length===1?"Выберите второй корабль":pool.length?"Идти в сцепке":"Идти дальше",()=>run(pool),true,pool.length===1),
        button("Забрать "+money(average(open)),()=>run(open)));
      return;
    }
    const mode=radar?plan[1]:new Set(plan).size;
    if (radar) {
      const row=(items,cls="")=>h("div",{class:"ar-pay "+cls},items.map(t=>h("span",{},t)));
      clear(prices,row(["Попало","Шанс","Коэф.","Выплата"],"muted"),
        rules.pay100[mode].map((rate,i)=>{
          const count=[1,3,3,1][i]*mode**i*(8-mode)**(3-i);
          const pay=Math.floor(amount*rate/100);
          return row([i+" из 3",percent(count*100/512),"×"+(rate/100).toLocaleString("ru-RU"),money(pay)],
            (pay>amount?"profit ":"")+(round?.state.hits===i?"outcome":""));
        }));
    } else {
      const counts=[[4,0,0,6],[1,3,3,3],[0,3,6,1]][mode-1];
      clear(prices,h("b",{},"Доставка без сцепки"),
        rules.pay100[mode].map((rate,i)=>counts[i]?h("div",{class:"row"},
          i+" из 3 · "+counts[i]+"/10",h("span",{class:"spacer"}),
          "×"+rate/100,h("b",{},money(Math.floor(amount*rate/100)))):null));
    }
    clear(actions,button(busy?(radar?"Сканируем…":"В пути…"):(radar?"Сканировать · ":"Отправить · ")+money(amount),()=>run(),true));
  }
  function remember(r) {
    round=r;
    app.me.activeRounds=(app.me.activeRounds||[]).filter(x=>x.game!==game);
    if (active()) { app.me.activeRounds.push(r); bet.set(r.bet,true); app.setBalance(r.balance); }
    else settle(app,r);
  }
  async function run(selection=null) {
    if (busy) return;
    const amount=bet.get();
    if (!selection&&amount>app.me.balance) return toast("Недостаточно ЛК","error");
    busy=true; clear(result); clear(answer);
    if (!selection) { round=null; shown=[]; pool=[]; }
    render();
    try {
      const {round:r}=selection?
        await send("rpc_polar_finish",{p_round_id:round.id,p_pool:selection,p_idempotency_key:key("tow")}):
        await send("rpc_polar_play",{p_game:game,p_bet:amount,p_plan:plan,p_idempotency_key:key(game)});
      plan=r.state.plan.slice();
      for (const n of r.state.draws.slice(shown.length)) {
        if (!reducedMotion()) await sleep(360);
        shown.push(n);
        if (radar) scope();
      }
      remember(r);
      pool=r.state.pool?.length===2?r.state.pool:[];
      if (!active()) clear(result,resultTag(r,(r.state.pool?.length===4?"Досрочная выплата":
        (radar?"Поймано ":"Доставлено ")+r.state.hits+"/3")+" · ×"+r.state.multiplier));
    } catch(e) {
      errorToast(e);
      if (["round_in_progress","round_finished","network"].includes(e.code)) {
        await app.refreshMe();
        round=activeRound(app,game);
        if (round) { plan=round.state.plan.slice(); bet.set(round.bet,true); }
        shown=round?.state.draws.slice()||[]; pool=[];
      }
    } finally { busy=false; render(); }
  }
  root.append(h("div",{class:"container stack"},
    ...head({route:game,eyebrow:"Северная станция",title:radar?"Радар":"Полярная почта",
      sub:radar?"Выберите от 1 до 7 соседних секторов. Луч идёт по часовой стрелке. Поймайте три сигнала, повторы считаются.":"Распределите три посылки. После первого удара льда решите, как вести караван.",
      badge:radar?"RTP 97%":"RTP 96,6–97%"}),
    h("section",{class:"dice-layout"},
      h("div",{class:"card stack ar-stage"+(radar?" ar-radar":"")},info,board,controls,result,
        h("div",{class:"row wrap"},practice,h("a",{href:"#/eggs",class:"small"},"Подсказки к пасхалкам ↗")),answer),
      h("div",{class:"card stack"},bet.el,prices,actions,
        h("small",{class:"muted"},"Выплата включает ставку. Округление вниз до целого ЛК. RTP до округления."))),
    footnote(rules,radar?"В центре круга показан шанс поймать каждый сигнал. Максимум — 7 секторов, потому что при полном круге всегда было бы 3 попадания.":
      "Один загруженный корабль — RTP 96,6%, два — 96,9%, три — 97%. Досрочная выплата равна среднему по четырём исходам до округления.")));
  render();
}
