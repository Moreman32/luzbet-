import { h, clear, fmt, toast, head, betInput, send, key, settle, resultTag, errorToast, footnote, currentRules } from "./game-kit.js?v=2.9.3";
import { reducedMotion, sleep } from "../ui.js?v=2.9.1";

export const table = game => ({ mount: (root, {app}) => mount(root, app, game) });

async function mount(root, app, game) {
  const keno = game === "keno";
  const rules = await currentRules(game);
  if (!rules.id) throw new Error("Стол пока недоступен");
  const picks = new Set(keno ? [] : [1]);
  const bet = betInput({app, key: game, min: rules.minBet, max: rules.maxBet, onChange: sync});
  const ticket = h("div", {class:"stack"});
  const result = h("div", {"aria-live":"polite"});
  const line = h("p", {class:"muted"});
  const play = h("button", {class:"btn primary", onclick: run});
  const balls = Array.from({length:3}, () => h("b", {class:"studio-token"}, "?"));
  let busy = false;
  const choices = Array.from({length:keno ? 10 : 4}, (_,i) => {
    const n = keno ? i+1 : i;
    return h("button", {class:"btn", onclick:()=>{
      if (busy) return;
      if (!keno) picks.clear();
      if (picks.has(n)) picks.delete(n); else picks.add(n);
      clear(result); line.textContent="";
      balls.forEach(el=>{el.textContent="?";el.classList.remove("hit");});
      sync();
    }}, keno ? n : ["0 орлов","1 орёл","2 орла","3 орла"][n]);
  });
  function sync() {
    choices.forEach((el,i)=>{
      const active = picks.has(keno ? i+1 : i);
      el.classList.toggle("primary",active);
      el.setAttribute("aria-pressed",String(active));
      el.disabled = busy || (keno && picks.size===3 && !active);
    });
    const amount = bet.get();
    clear(ticket, rules.pay100.map((rate,i)=>h("div", {class:"row "+(!keno && picks.has(i)?"gold":"")},
      h("span",{}, (keno ? "Совпадений " : "Орлов ")+i+" · "+(keno?["35/120","63/120","21/120","1/120"]:["1/8","3/8","3/8","1/8"])[i]),
      h("span",{class:"spacer"}), h("b",{}, "×"+rate/100+" · "+fmt(Math.floor(amount*rate/100))+" ЛК"))));
    play.disabled = busy || (keno && picks.size!==3);
    play.textContent = busy ? "Идёт розыгрыш…" : play.disabled ? "Выберите ещё "+(3-picks.size) : "Поставить "+fmt(amount)+" ЛК";
  }
  async function run() {
    if (busy || play.disabled) return;
    const amount=bet.get();
    if (amount>app.me.balance) return toast("Недостаточно ЛК","error");
    busy=true; bet.disable(true); sync(); clear(result); line.textContent="";
    balls.forEach(el=>{el.textContent="…";el.classList.remove("hit");});
    try {
      const {round:r,egg}=await send("rpc_studio_play",{p_game:game,p_bet:amount,p_picks:[...picks],p_idempotency_key:key(game)});
      settle(app,r,{memeEl:line});
      if (egg?.fresh) {
        app.setBalance(egg.balance);
        toast("🥚 "+egg.title+" · +"+fmt(egg.reward)+" ЛК","ok");
      }
      for (const [i,n] of r.state.draws.entries()) {
        if (!reducedMotion()) await sleep(260);
        balls[i].textContent=keno?n:n?"Орёл":"Решка";
        balls[i].classList.toggle("hit",keno?picks.has(n):r.payout>0);
      }
      clear(result,resultTag(r,(keno?"Совпадений":"Орлов")+" — "+r.state.hits+" · ×"+r.state.multiplier));
    } catch(e) { errorToast(e); }
    finally { busy=false; bet.disable(false); sync(); }
  }
  root.append(h("div",{class:"container stack"},
    ...head({route:game,eyebrow:"Студия · Прямой эфир",title:keno?"Кено · Тройка":"Совет директоров",
      sub:keno?"Отметьте три числа. Барабан выдаст три разных шара. Порядок не важен.":"Три директора подбрасывают по монете. Сколько выпадет орлов?",
      badge:keno?"RTP 97%":"RTP 96,75–97%"}),
    h("section",{class:"dice-layout"},
      h("div",{class:"card gilded stack studio-stage"},
        h("div",{class:"studio-draw"},balls),
        h("div",{class:"studio-picks",style:{gridTemplateColumns:"repeat("+(keno?5:2)+",1fr)"}},choices),
        result,line),
      h("div",{class:"card stack"},bet.el,h("b",{},keno?"Выплата за билет":"Выплата при точном прогнозе"),ticket,play,
        h("small",{class:"muted"},"Выплата включает ставку и округляется вниз до целого ЛК. RTP до округления."))),
    footnote(rules,keno?"Три извлечения без возврата из чисел 1–10. Один угаданный номер возвращает 40% ставки.":"Три независимых броска. Решка = 0, орёл = 1. При несовпадении суммы выплата равна нулю.")));
  sync();
}
