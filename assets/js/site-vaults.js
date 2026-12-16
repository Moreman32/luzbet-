import { h, clear } from "./ui.js?v=2.9.1";

const digits = [..."1234567890"];
const puzzles = {
  dial: ["lobby",".hero-title em","Опечатанный регулятор","Стрелка стоит на +1. Сделайте два поворота против часовой и один по часовой. На втором шаге стрелка должна оказаться ниже нуля.",3,["↶ −1","↷ +1"],"Техник снял ручку с регулятора. Теперь ею открывают окно."],
  pager: ["lobby",".lb-welcome > .eyebrow","Одно непрочитанное","Передайте HELLO. На старом телефоне каждой букве соответствует одна цифра.",5,["1","2 ABC","3 DEF","4 GHI","5 JKL","6 MNO","7 PQRS","8 TUV","9 WXYZ","0"],"HELLO доставлено. Ответ придёт в 1998 году."],
  stamp: ["office",".office-stamp","Заявка на обед","Сначала заполните бланк. Подпись ставят до печати. Обед стынет.",3,["Подписать","Печать","Заполнить"],"Суп согласовали. На второе потребуется отдельное заявление."],
  legal: ["office",".office-hero > .eyebrow","Окно № 67","Вам нужно в кассу. Касса требует справку из архива, архив — направление из приёмной. Обойдите кабинеты без повторов.",3,["Касса","Приёмная","Архив"],"Вам выдали справку о том, что другие справки не нужны."],
  podium: ["rating",".meme-sticker","Судья уснул","Вручите медали от золота до бронзы. Побеждает самое короткое время.",3,["12,01 с","11,09 с","11,90 с"],"Первое место ушло за кофе. Второе до сих пор бежит с апелляцией."],
  badge: ["profile",".game-head > .badge.gold","Служебный псевдоним","Соберите позывной ночного ревизора. Он видит в темноте, летает и говорит «у-у».",4,["В","О","С","А"],"Позывной СОВА принят. Утренние совещания официально отменены."],
  tape: ["history",".meme-sticker","Магнитофон бухгалтера","Верните ленту из конца к началу. Перематывать можно только после остановки. Затем включите запись на прослушивание.",3,["⏪ Назад","⏹ Стоп","▶ Слушать"],"На плёнке слышно, как бухгалтер шепчет калькулятору «ну пожалуйста»."],
  mirror: ["fairness",".game-head .eyebrow","Отпечаток за стеклом","В отражении виден код 4067. Введите цифры в обратном порядке.",4,digits,"Зеркало проверено. Единственное расхождение — пробор ведущего."],
  nest: ["eggs",".game-head .eyebrow","Контрабанда в гнезде","Снимите четыре слоя с посылки. Снаружи внутрь, от самого большого к самому маленькому.",4,["Коробка 20 см","Яйцо 4 см","Ящик 40 см","Футляр 8 см"],"Внутри лежала записка «Осторожно, хрупкое». Спасибо, очень вовремя."],
  signal: ["eggs",".hunt-progress > div:first-child .eyebrow","Рация под столом","Отправьте SOS без пауз. S — три коротких, O — три длинных.",9,["· Короткий","— Длинный"],"Вас услышали. Спасатели уже поднимаются. У них пицца."]
};

export function attachVaults(root,route,modal,submit,signal) {
  let dialog;
  function open(id,trigger) {
    if (dialog) return;
    const [,,title,task,size,labels,ending]=puzzles[id];
    const keys=id==="dial"?"LR":id==="signal"?".-":"1234567890";
    const trail=[], display=h("div",{class:"vault-display",role:"status"});
    const note=h("p",{class:"muted",role:"status"});
    let pending=false,refresh=false;
    const controls=h("div",{class:"vault-buttons"});
    function sync(){
      display.textContent=trail.map(i=>labels.length===10?keys[i]:labels[i]).join("  ") || "○ ".repeat(size);
      if(id==="dial") display.textContent+=" · "+trail.reduce((n,i)=>n+(i?1:-1),1);
      [...controls.children].forEach((el,i)=>el.disabled=pending||(size===labels.length&&trail.includes(i)));
    }
    const reset=h("button",{class:"btn ghost sm",onclick:()=>{trail.length=0;note.textContent="";sync();}},"Сначала");
    async function press(i){
      if(pending) return;
      trail.push(i); note.textContent=""; sync();
      if(trail.length<size) return;
      pending=true; reset.disabled=true; sync();
      const answer=trail.map(n=>keys[n]).join("");
      const result=await submit(id,answer);
      if(signal.aborted || !display.isConnected) return;
      if(result?.solved) {
        refresh=route==="eggs" && result.fresh;
        clear(controls); reset.remove();
        display.textContent=result.fresh?"🥚 "+result.title+" · +"+result.reward+" ЛК":"✓ Уже найдено";
        note.textContent=ending;
      } else {
        note.textContent=result?"Замок не поддался. Можно попробовать снова.":"Связь с архивом прервалась. Обновите страницу.";
        pending=false; reset.disabled=false; trail.length=0; sync();
      }
    }
    controls.append(...labels.map((label,i)=>h("button",{class:"btn sm",onclick:()=>press(i)},label)));
    sync();
    dialog=modal(h("section",{class:"stack site-vault"},h("div",{class:"eyebrow"},"Секрет конторы"),h("h2",{},title),
      h("p",{},task),display,controls,note,h("div",{class:"row wrap"},reset,h("button",{class:"btn sm",onclick:()=>dialog.close()},"Закрыть"))),
      {onClose:()=>{dialog=null;if(signal.aborted)return; if(refresh)root.dispatchEvent(new Event("vault-found")); else if(trigger.isConnected)trigger.focus();}});
  }
  for(const [id,[page,selector]] of Object.entries(puzzles)){
    if(page!==route) continue;
    const target=root.querySelector(selector);
    if(!target) continue;
    target.removeAttribute("aria-hidden");
    target.tabIndex=0;
    target.setAttribute("role","button");
    target.setAttribute("aria-haspopup","dialog");
    target.addEventListener("click",()=>open(id,target),{signal});
    target.addEventListener("keydown",event=>{
      if(["Enter"," "].includes(event.key)){event.preventDefault();open(id,target);}
    },{signal});
  }
  signal.addEventListener("abort",()=>dialog?.close(),{once:true});
}
