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
  function scope() {
    const [start,width]=plan;
    board.style.setProperty("--start",(45*start-22.5)+"deg");
    board.style.setProperty("--beam",45*width+"deg");
    clear(board,ids(8).map(i=>{
      const a=i*Math.PI/4, count=shown.filter(n=>n===i).length;
      const on=(i+8-start)%8<width;
      return h("button",{class:["ar-sector",on&&"lit",count&&"ping"],disabled:busy,
        "aria-label":"Сектор "+(i+1),"aria-pressed":String(on),
        style:{left:50+38*Math.sin(a)+"%",top:50-38*Math.cos(a)+"%"},
        onclick:()=>change(()=>plan[0]=i)},i+1,count?h("small",{},"•".repeat(count)):null);
    }),h("b",{class:"ar-center"},shown.length?shown.filter(n=>(n+8-start)%8<width).length+"/3":"◎"));
    clear(controls,[1,2,4].map(w=>button(w+" из 8",()=>change(()=>plan[1]=w),width===w)));
    info.textContent=shown.length?"Сигналы · "+numbers(shown):"Выберите начало луча и его ширину";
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
    const counts=radar?ids(4).map(i=>[1,3,3,1][i]*mode**i*(8-mode)**(3-i)):
      [[4,0,0,6],[1,3,3,3],[0,3,6,1]][mode-1];
    clear(prices,h("b",{},radar?"Сигналы в луче":"Доставка без сцепки"),
      rules.pay100[mode].map((rate,i)=>counts[i]?h("div",{class:"row"},
        i+" из 3 · "+counts[i]+"/"+(radar?512:10),h("span",{class:"spacer"}),
        "×"+rate/100,h("b",{},money(Math.floor(amount*rate/100)))):null));
    clear(actions,button(busy?"В пути…":(radar?"Сканировать · ":"Отправить · ")+money(amount),()=>run(),true));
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
      sub:radar?"Направьте луч по часовой стрелке. Каждый из трёх сигналов может попасть в любой сектор.":"Распределите три посылки. После первого удара льда решите, как вести караван.",
      badge:radar?"RTP 97%":"RTP 96,6–97%"}),
    h("section",{class:"dice-layout"},
      h("div",{class:"card stack ar-stage"},info,board,controls,result,
        h("div",{class:"row wrap"},practice,h("a",{href:"#/eggs",class:"small"},"Подсказки к пасхалкам ↗")),answer),
      h("div",{class:"card stack"},bet.el,prices,actions,
        h("small",{class:"muted"},"Выплата включает ставку. Округление вниз до целого ЛК. RTP до округления."))),
    footnote(rules,radar?"Повторы засчитываются. Шанс одного попадания равен доле подсвеченных секторов.":
      "Один загруженный корабль — RTP 96,6%, два — 96,9%, три — 97%. Досрочная выплата равна среднему по четырём исходам до округления.")));
  render();
}
