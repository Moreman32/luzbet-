import { h, clear } from "./ui.js?v=2.9.1";

// The decoder is a rehearsal only. The server verifies each paid round.
export const clues = {
  pi: ["1,3,4","Какое число написано на круглой печати? Начните с 3,14.","Попросил круглый отчёт. Получил три цифры и бесконечное приложение."],
  sos: ["3,6,9","Смотрите на правую колонку телефонной клавиатуры.","Маяк работает. К офису пришвартовался паром из Лимасола."],
  fib: ["3,5,8","Сложите два предыдущих числа. Повторите ещё дважды.","Вчера у нас было два кролика. Сегодня у одного уже есть подчинённые."],
  square: ["1,4,9","Посчитайте клетки в квадратах со стороной 1, 2 и 3.","Квадратные шары согласованы. Теперь ищем, кто будет крутить барабан вручную."],
  binary: ["2,4,8","Два, дважды два, дважды четыре.","Админ удвоил память. Теперь я помню два пароля. Оба старые."],
  echo: ["010","Крайние монеты молчат. В центре один орёл.","Проверка микрофона. Раз, два… Из бухгалтерии ответили «три» и выставили счёт за четвёртый."],
  island: ["101","Решка сидит в середине, орлы на крайних местах.","Решке досталось место между двумя орлами. Подлокотников у неё нет."],
  silence: ["000","Три одинаковые монеты. Ни одной птицы.","Впервые слышно, как тикают часы. Оказалось, это стажёр печатает двумя пальцами."],
  flock: ["111","На каждом из трёх мест сидит орёл.","Все трое расправили крылья. Заседание перенесли в ангар."],
  late: ["001","Сперва две решки. Орёл входит после них.","Третий директор опоздал по уважительной причине. Ждал, пока его подбросят."]
};

export function decode(game, values) {
  const key = game==="keno" ? [...values].sort((a,b)=>a-b).join(",") : values.join("");
  return Object.keys(clues).find(id=>clues[id][0]===key);
}

export function decoder(items) {
  const sheet=h("div",{class:"stack"});
  const found=items.filter(x=>x.mine).length;
  function show(game) {
    const keno=game==="keno";
    const list=items.filter(x=>clues[x.id.slice(7)][0].includes(",")===keno);
    const values=keno?[]:[0,0,0];
    const feedback=h("p",{role:"status",class:"gold"});
    const buttons=Array.from({length:keno?10:3},(_,i)=>h("button",{class:"btn sm",type:"button",onclick:()=>{
      if(keno) {
        const pos=values.indexOf(i+1);
        if(pos<0) values.push(i+1); else values.splice(pos,1);
      } else values[i]=1-values[i];
      feedback.textContent="";
      sync();
    }}));
    const verify=h("button",{class:"btn",onclick:()=>{
      const answer=decode(game,values);
      const entry=list.find(x=>x.id==="studio_"+answer);
      feedback.textContent=entry ? "Код разгадан · "+entry.title+". "+clues[answer][2] : "В архиве такой записи нет. Сверьтесь с уликами ниже.";
    }},"Проверить версию");
    function sync(){
      buttons.forEach((b,i)=>{
        const selected=keno?values.includes(i+1):!!values[i];
        b.textContent=keno?i+1:selected?"Орёл":"Решка";
        b.setAttribute("aria-pressed",String(selected));
        b.classList.toggle("primary",selected);
        b.disabled=keno&&values.length===3&&!selected;
      });
      verify.disabled=values.length!==3;
    }
    sync();
    clear(sheet,h("div",{class:"row wrap"},["keno","coins"].map((id,i)=>h("button",{class:"btn sm"+(game===id?" primary":""),"aria-pressed":String(game===id),onclick:()=>show(id)},i?"Совет":"Кено"))),
      h("p",{},keno?"Выберите три номера. В настоящем раунде важен билет, порядок не важен.":"Нажимайте на монеты, чтобы перевернуть их. В игре важен фактический порядок выпадения слева направо. Прогноз на него не влияет."),
      h("div",{class:"decoder-keys",style:{gridTemplateColumns:"repeat("+(keno?5:3)+",1fr)"}},buttons),verify,feedback,
      h("ul",{class:"hunt-list"},list.map(x=>{
        const [code,hint,joke]=clues[x.id.slice(7)];
        return h("li",{class:["hunt-item",x.mine&&"got"]},
          h("div",{class:"hunt-top"},h("b",{},(x.mine?"✓ ":"")+x.title),h("small",{class:"gold"},(x.mine?"Получено ":"Премия ")+x.reward+" ЛК")),
          h("p",{},x.hint),h("details",{},h("summary",{},x.mine?"Запись эфира":"Ещё одна улика"),h("p",{},x.mine?joke:hint),
            h("details",{},h("summary",{},"Показать ответ"),keno?code.split(",").join(" · "):[...code].map(v=>v==="1"?"Орёл":"Решка").join(" · "))));
      })),h("a",{class:"btn",href:"#/"+game},keno?"К столу Кено →":"В зал Совета →"));
  }
  show("keno");
  return h("section",{class:"card stack studio-decoder"},
    h("div",{class:"eyebrow"},"Архив ведущего · "+found+" из "+items.length),
    h("h3",{},"Десять пропавших записей"),
    h("p",{class:"muted"},"Здесь можно проверить разгадку бесплатно. Премию за каждую запись начисляют один раз в завершённом раунде за ЛК."),sheet);
}
