import { h, clear } from "./ui.js?v=2.9.1";

// Times belong to the story. The hunt is available around the clock.
const cases = {
  power:["lobby","#games > .row .eyebrow","22:17","Погасить этаж",
    "Оставьте все окна тёмными. Кнопка переключает своё окно и соседей по вертикали и горизонтали.",
    "Дважды нажать одно окно — всё равно что ни разу. Начните с двух левых окон верхнего ряда."],
  fax:["lobby",".lb-memo .eyebrow","04:05","Последний факс",
    "Восстановите рисунок. Числа над столбцами и слева от строк — длины групп закрашенных клеток по порядку. Между группами хотя бы один пробел. Четыре угла остаются пустыми.",
    "Три одиночки в пяти клетках помещаются только одним способом."],
  safe:["office",".office-hero h1","01:22","Сейф свидетеля",
    "Четыре разные цифры. Слева от черты — сколько цифр на своём месте, справа — сколько есть в коде, но стоят не там.",
    "2035  1 | 2     4812  1 | 0\n5703  1 | 2     6520  0 | 3\n0197  0 | 2     7298  0 | 2",
    "Вторая строка исключает три цифры сразу. Проверьте по очереди, какая из четырёх могла остаться."],
  tower:["history",".game-head .eyebrow","03:40","Архив на колёсах",
    "Перенесите все три папки с первой полки на третью за семь переносов. Выберите полку-источник, затем получателя. Большую папку нельзя класть на меньшую.",
    "Освободите большую папку за три переноса. Две меньшие к этому моменту должны быть на второй полке."],
  horse:["rating",".rating-head .eyebrow","20:15","Конь вне конкурса",
    "Начните с 1. Обойдите все доступные клетки шахматным конём без повторов и завершите маршрут на 6.",
    "Конь смещается на две клетки по одной оси и на одну по другой. Первый ход ведёт вниз."],
  clock:["profile",".grid .meme-sticker","05:50","Часы без стрелок",
    "В видеозаписи виден циферблат с двумя стрелками в зеркале. В отражении 09:20. Съёмка шла между полуночью и рассветом. Введите реальное время четырьмя цифрами.",
    "Отнимите отражённое время от двенадцати часов. Не забудьте начальный ноль."],
  grid:["fairness",".card.gilded > h3","00:36","Шифр ревизора",
    "Записка 52 · 41 · 31 · 25. Сначала строка, затем столбец. По ошибке каждый номер строки сдвинут на один вперёд по кругу. Верните строки на место.",
    "А Б В Г Д\nЕ Ж З И К\nЛ М Н О П\nР С Т У Ф\nХ Ц Ч Ш Я",
    "Если в записке первая строка, нужна пятая. Столбцы не меняйте."],
  bits:["profile",".grid .card > .eyebrow","23:02","Чёрный ящик",
    "Сотрите помехи с четырёх записей. Секретная маска 1010. Одинаковые биты дают 0, разные — 1. Переведите каждую очищенную строку в одну цифру.",
    "1101   1001   1011   1100",
    "Вес разрядов слева направо — 8, 4, 2, 1. Первая строка после очистки 0111."],
  maze:["office",".office .game-head .eyebrow","02:18","План эвакуации",
    "Пройдите тёмный этаж из верхнего левого угла в нижний правый за восемь шагов. Видны только выходы из текущей комнаты. Посетите обе красные точки по порядку.",
    "Сначала пройдите через клетку 10, затем через 7. Стены отмечены закрытыми направлениями."],
  train:["history",".game-head h1","21:09","Последний лифт",
    "Лифт посетил этажи 1, 2, 3 и 4 по одному разу. Сначала он спустился ровно на два этажа, затем поднялся на один. Последним был самый низкий этаж. Восстановите маршрут.",
    "Этаж 1 уже занят. Какой спуск на два этажа остаётся?"],
  air:["eggs","#night-journal","06:00","Нулевая студия",
    "Ведущий вышел из студии, но микрофон остался включён. Составьте пароль из десяти букв в порядке ночного эфира, начиная с 20:00.",
    "После 23 часов идёт полночь. Пробелы в пароле не нужны."]
};

export const isNightCase = id => id.startsWith("night_") && Object.hasOwn(cases,id.slice(6));

const button=(text,click)=>h("button",{type:"button",class:"btn sm",onclick:click},text);
const neighbors = [[0,1],[1,5],[5,9],[9,10],[10,6],[6,7],[7,11],[11,15],[0,4],[4,8],[8,12],[12,13],[13,14],[1,2],[2,3]];
function board(id,body,report) {
  const size=id==="fax"?5:id==="maze"?4:3;
  const cells=h("div",{class:"shift-grid",style:{gridTemplateColumns:"repeat("+(size+(id==="fax"?1:0))+",1fr)"}});
  const readout=h("div",{class:"shift-readout",role:"status"});
  const trace=[], bits=Array(size*size).fill(0), shelves=[[3,2,1],[],[]];
  let origin=null, pos=0;
  const lit=i=>[0,4,6,7].includes(i)!==Boolean(bits.reduce((sum,b,j)=>sum+b*(Math.abs(i%3-j%3)+Math.abs(Math.floor(i/3)-Math.floor(j/3))<=1),0)%2);
  const near=(a,b)=>neighbors.some(([x,y])=>x===a&&y===b||x===b&&y===a);
  function tap(i){
    report("");
    if(id==="tower"){
      if(origin===null){if(shelves[i].length) origin=i;}
      else if(origin===i) origin=null;
      else if(trace.length>=14 || shelves[i].at(-1)<shelves[origin].at(-1))return report("Так положить нельзя. Выберите другую полку или начните сначала.");
      else {shelves[i].push(shelves[origin].pop());trace.push(origin+1,i+1);origin=null;}
    } else if(id==="horse"){
      const j=trace.at(-1)-1;
      if(trace.length && Math.abs(i%3-j%3)*Math.abs(Math.floor(i/3)-Math.floor(j/3))!==2)return report("Нужен ход конём.");
      if(!trace.length&&i!==0)return report("Начните с 1.");
      trace.push(i+1);
    } else bits[i]^=1;
    draw();
  }
  function draw(){
    clear(cells);
    if(id==="tower"){
      for(let i=0;i<3;i++){
        const key=button("",()=>tap(i));
        key.classList.add("shift-shelf");
        key.append(...[...shelves[i]].reverse().map(n=>h("i",{style:{width:(n*26+16)+"%"}},n)),h("b",{},"№ "+(i+1)));
        key.setAttribute("aria-pressed",String(origin===i));
        cells.append(key);
      }
      readout.textContent="Переносы · "+trace.length/2+" / 7";
      return;
    }
    const hints=["3","1 1","1 1 1","1 1","3"];
    if(id==="fax")cells.append(h("b",{}),...hints.map(n=>h("b",{},n)));
    for(let i=0;i<bits.length;i++){
      if(id==="fax"&&i%5===0)cells.append(h("b",{},hints[i/5]));
      if(id==="maze"){
        cells.append(h("span",{class:i===pos?"current":i===9||i===6?"target":""},i===pos?"●":i===15?"⚑":i+1));
        continue;
      }
      const on=id==="power"?lit(i):id==="horse"?trace.includes(i+1):bits[i];
      const b=button(id==="horse"?i===4?"×":i+1:on?"●":"·",()=>tap(i));
      b.setAttribute("aria-pressed",String(!!on));
      b.setAttribute("aria-label","Клетка "+(i+1));
      if(id==="horse")b.disabled=i===4||on;
      cells.append(b);
    }
    readout.textContent=id==="power"?"Горит окон · "+bits.filter((_,i)=>lit(i)).length:id==="horse"?trace.join(" → "):id==="maze"?"Шаги · "+trace.length+" / 8":"Закрашено · "+bits.filter(Boolean).length;
    if(id==="maze")for(const [i,b] of [...arrows.children].entries())b.disabled=trace.length>=8||!near(pos,pos+[-4,4,-1,1][i]);
  }
  const arrows=h("div",{class:"row wrap"},[... "↑↓←→"].map((label,i)=>button(label,()=>{
    pos+=[-4,4,-1,1][i];trace.push("UDLR"[i]);draw();
  })));
  body.append(cells,readout);
  if(id==="maze")body.append(arrows);
  draw();
  return ()=>["power","fax"].includes(id)?bits.join(""):trace.join("");
}

export function attachNight(root,route,modal,submit,signal){
  let dialog;
  async function open(id,trigger){
    if(dialog)return;
    const [,,time,title,task,...extras]=cases[id];
    const hint=extras.pop();
    const desk=h("div",{class:"stack"});
    const note=h("div",{role:"status",class:"gold"});
    const report=text=>{note.textContent=text;};
    const action=h("div",{class:"row wrap"});
    const panel=h("section",{class:"stack night-panel"},
      h("div",{class:"eyebrow"},"Ночная смена · "+time),h("h2",{},title),h("p",{},task),
      extras.map(t=>h("pre",{class:"night-evidence"},t)),desk,
      h("details",{},h("summary",{},"Вскрыть конверт с подсказкой"),h("p",{},hint)),note,action);
    let won=false;
    const close=button("Закрыть",()=>dialog.close());
    action.append(close);
    dialog=modal(panel,{onClose:()=>{
      dialog=null;
      if(signal.aborted)return;
      if(won&&route==="eggs")root.dispatchEvent(new Event("vault-found"));
      else if(trigger.isConnected)trigger.focus();
    }});
    if(id==="air"){
      report("Проявляем плёнку…");
      const data=await submit("notes","");
      if(!panel.isConnected)return;
      if(!data?.notes)return report("Нет связи с архивом. Обновите страницу.");
      const found=Object.keys(data.notes).length;
      panel.insertBefore(h("div",{class:"shift-film"},Object.entries(cases).filter(([k])=>k!=="air").map(([k,c])=>
        h("div",{},h("small",{},c[2]),h("b",{},data.notes["night_"+k]||"·")))),desk);
      if(found<10)return report("Фрагментов "+found+" из 10. Соберите остальные, чтобы открыть микрофон.");
      report("");
    }
    let answer;
    function reset(){
      report("");clear(desk);
      if(["power","fax","tower","horse","maze"].includes(id)){
        answer=board(id,desk,report);
      }else{
        const letters=["grid","air"].includes(id);
        const input=h("input",{class:"input",maxlength:24,autocomplete:"off",inputmode:letters?"text":"numeric",
          placeholder:letters?"Слово по-русски":"Четыре цифры","aria-label":"Ответ",onkeydown:e=>{
            if(e.key==="Enter"&&!e.isComposing){e.preventDefault();check.click();}
          }});
        desk.append(input);
        answer=()=>input.value.toUpperCase().replace(/[\s:]/g,"");
      }
    }
    const again=button("Сначала",reset);
    const check=button("Проверить",async()=>{
      if(!answer())return report("Сначала введите ответ.");
      check.disabled=again.disabled=true;
      desk.inert=true;
      report("Проверяем…");
      const r=await submit(id,answer());
      if(!panel.isConnected)return;
      check.disabled=again.disabled=false;desk.inert=false;
      if(!r?.solved)return report(!r?"Нет связи с архивом. Обновите страницу.":r.locked?"Нужны все десять фрагментов.":"Не совпало. Можно исправить ответ или открыть подсказку.");
      won=true;
      clear(desk,h("div",{class:"night-evidence"},id==="air"?"● В ЭФИРЕ · 06:00":"ФРАГМЕНТ · "+time+" · "+r.letter),
        h("p",{},id==="air"?"— Вы меня слышите? Я всю ночь вёл эфир с выключенным микрофоном. А вы всё-таки собрали передачу по кусочкам!":"Запись сохранена. Все фрагменты можно посмотреть в журнале «Ночной смены»."));
      report(r.fresh?"Найдено · +"+r.reward+" ЛК":"Уже в коллекции");
      clear(action,close);
      if(id!=="air")action.prepend(h("a",{class:"btn sm",href:"#/eggs"},"К журналу"));
      close.focus();
    });
    action.prepend(check,again);
    reset();
  }
  for(const [id,[page,selector]] of Object.entries(cases)){
    if(page!==route || id==="maze"&& !location.hash.startsWith("#/office/rules"))continue;
    const target=root.querySelector(selector);
    if(!target)continue;
    target.setAttribute("aria-haspopup","dialog");
    if(target.tagName!=="BUTTON"){
      target.setAttribute("role","button");target.tabIndex=0;
      target.addEventListener("keydown",event=>{
        if(["Enter"," "].includes(event.key)){event.preventDefault();open(id,target);}
      },{signal});
    }
    target.addEventListener("click",()=>open(id,target),{signal});
  }
  signal.addEventListener("abort",()=>dialog?.close(),{once:true});
}
