import { decode, clues } from "../studio-secrets.js";
import { h, clear, fmt, toast, head, betInput, send, key, settle, resultTag, errorToast, footnote, autoBet, currentRules } from "./game-kit.js?v=2.9.11";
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
  const line = h("div", {class:"studio-voice","aria-live":"polite"});
  const face = h("img",{alt:"",loading:"lazy",onerror:e=>{e.target.hidden=true;}});
  function say(pose,title,text) {
    face.src="tv/assets/reactions/"+pose+".webp";
    clear(line,face,h("div",{},h("small",{},title),text));
  }
  const lines=keno ? [
    ["Барабан выдал три номера. Все из соседнего отдела.","Совпадений нет. Зато все три шара могут подтвердить алиби друг друга."],
    ["Один номер узнал нас. Двое сделали вид, что мы не знакомы.","Один шар вышел на работу. Остальные подключились без камеры."],
    ["Два совпадения. Третий шар всё ещё ищет парковку.","Двое в кадре. Третий ушёл за кофе и попал в другой тираж."],
    ["Три из трёх! От волнения я зачитал номер собственного пропуска.","Весь билет на экране. Режиссёр, это прямой эфир или мы уже печатаем плакат?"]
  ] : [
    ["Ноль орлов. Протокол подписали тремя отпечатками решки.","В зале ни одной птицы. Можно открывать окна."],
    ["Один орёл попросил слова. Решки попросили уложиться в минуту.","Две решки против орла. Орёл потребовал пересчитать крылья."],
    ["Два орла приняли бюджет. Решка приложила особое мнение на сорока листах.","Орлы голосовали за панорамные окна. Решка попросила шторы."],
    ["Три орла. Первое единогласное решение — пересесть повыше.","Все трое за. Осталось выяснить, какой был вопрос."]
  ];
  let turn=0;
  say("thinking","Из аппаратной",keno?"На барабане нашли следы лап. Бусинка говорит, что проверяла пломбу.":"У нас три директора и одна ручка. Подписывать протокол будем по очереди.");
  const play = h("button", {class:"btn primary", onclick: () => run()});
  const balls = Array.from({length:3}, () => h("b", {class:"studio-token"}, "?"));
  const stage = h("div", {class:"studio-draw"},balls);
  const stateLabel = h("div", {class:"studio-label"}, keno?"Барабан · 3 из 10":"Зал заседаний · 3 голоса");
  let busy = false, autoOn = false;
  const auto = autoBet({
    key: game, run: () => run(true),
    hint: keno ? "Повторяет билет с выбранными тремя числами." : "Повторяет прогноз на выбранное число орлов.",
    onState(on) { autoOn=on; sync(); }
  });
  function reset() {
    clear(result);
    balls.forEach(el=>{el.textContent="?";el.className="studio-token";});
    choices.forEach(el=>el.classList.remove("match","drawn"));
    stage.classList.remove("rolling");
  }
  const choices = Array.from({length:keno ? 10 : 4}, (_,i) => {
    const n = keno ? i+1 : i;
    return h("button", {class:"btn", onclick:()=>{
      if (busy || autoOn) return;
      if (!keno) picks.clear();
      if (picks.has(n)) picks.delete(n); else picks.add(n);
      reset();
      sync();
    }}, keno ? n : ["0 орлов","1 орёл","2 орла","3 орла"][n]);
  });
  function sync() {
    choices.forEach((el,i)=>{
      const active = picks.has(keno ? i+1 : i);
      el.classList.toggle("primary",active);
      el.setAttribute("aria-pressed",String(active));
      el.disabled = busy || autoOn || (keno && picks.size===3 && !active);
    });
    const amount = bet.get();
    clear(ticket, rules.pay100.map((rate,i)=>h("div", {class:"row "+(!keno && picks.has(i)?"gold":"")},
      h("span",{}, (keno ? "Совпадений " : "Орлов ")+i+" · "+(keno?["35/120","63/120","21/120","1/120"]:["1/8","3/8","3/8","1/8"])[i]),
      h("span",{class:"spacer"}), h("b",{}, "×"+rate/100+" · "+fmt(Math.floor(amount*rate/100))+" ЛК"))));
    const missing = keno && picks.size!==3;
    bet.disable(busy || autoOn);
    play.disabled = busy || autoOn || missing;
    if (!autoOn) auto.el.querySelector(".gk-auto-btn").disabled = busy || missing;
    play.textContent = busy ? "Идёт розыгрыш…" : autoOn ? "Автоставка включена" : missing ? "Выберите ещё "+(3-picks.size) : "Поставить "+fmt(amount)+" ЛК";
  }
  async function run(automatic=false) {
    if (busy || automatic!==autoOn || (keno && picks.size!==3)) return null;
    const amount=bet.get();
    if (amount>app.me.balance) { toast("Недостаточно ЛК","error"); return null; }
    busy=true; reset(); sync();
    stage.classList.add("rolling");
    try {
      const {round:r,egg}=await send("rpc_studio_play",{p_game:game,p_bet:amount,p_picks:[...picks],p_idempotency_key:key(game)});
      settle(app,r);
      if (egg?.fresh) {
        app.setBalance(egg.balance);

      }
      for (const [i,n] of r.state.draws.entries()) {
        if (!reducedMotion()) await sleep(i===0?480:320);
        balls[i].classList.add("revealed",keno?"ball":n?"eagle":"tails");
        if (keno) choices[n-1].classList.add(picks.has(n)?"match":"drawn");
        balls[i].textContent=keno?n:n?"Орёл":"Решка";
        balls[i].classList.toggle("hit",keno?picks.has(n):r.payout>0);
      }
      const secret=decode(game,keno?r.state.picks||[...picks]:r.state.draws);
      if (egg?.fresh && secret) {
        say("celebration",egg.title+" · +"+fmt(egg.reward)+" ЛК",clues[secret][2]);
        toast("🥚 "+egg.title+" · +"+fmt(egg.reward)+" ЛК","ok");
      } else {
        const options=lines[r.state.hits];
        say(r.payout>r.bet?"celebration":"confused","Ведущий · после эфира",options[turn++%options.length]);
      }
      if (!keno) choices[r.state.hits].classList.add(r.payout?"match":"drawn");
      clear(result,resultTag(r,(keno?"Совпадений":"Орлов")+" — "+r.state.hits+" · ×"+r.state.multiplier));
      return r;
    } catch(e) { reset(); errorToast(e); return null; }
    finally { stage.classList.remove("rolling"); busy=false; sync(); }
  }
  root.append(h("div",{class:"container stack"},
    ...head({route:game,eyebrow:"Студия · Прямой эфир",title:keno?"Кено · Тройка":"Совет директоров",
      sub:keno?"Отметьте три числа. Барабан выдаст три разных шара. Порядок не важен.":"Три директора подбрасывают по монете. Сколько выпадет орлов?",
      badge:keno?"RTP 97%":"RTP 96,75–97%"}),
    h("section",{class:"dice-layout"},
      h("div",{class:"card stack studio-stage studio-"+game},
        stateLabel,stage,
        h("div",{class:"studio-picks",style:{gridTemplateColumns:"repeat("+(keno?5:2)+",1fr)"}},choices),
        result,line,h("a",{href:"#/eggs",class:"small"},"🎙 Архив ведущего · разгадать секреты бесплатно →")),
      h("div",{class:"card stack"},bet.el,h("b",{},keno?"Выплата за билет":"Выплата при точном прогнозе"),ticket,play,auto.el,
        h("small",{class:"muted"},"Выплата включает ставку и округляется вниз до целого ЛК. RTP до округления."))),
    footnote(rules,keno?"Три извлечения без возврата из чисел 1–10. Один угаданный номер возвращает 40% ставки.":"Три независимых броска. Решка = 0, орёл = 1. При несовпадении суммы выплата равна нулю.")));
  sync();
}
