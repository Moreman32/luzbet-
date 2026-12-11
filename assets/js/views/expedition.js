import {outcome,endings,symbols,tiers,encounters,flavour} from '../trip/stories.mjs?v=2.10.1';
import {h,clear,fmt,toast,betInput,send,key,activeRound,settle,fairBadge,switcher} from './game-kit.js?v=2.9.1';
import {drawer} from '../ui.js?v=2.9.1';
import {render,travel} from '../trip/scene.mjs?v=2.10.1';
import {findLoot,advance,visitor,deals,bargain,caps,amount,shop,price,odds,event,weak} from '../trip/engine.mjs?v=2.10.1';
import {places,missions,all,items,recipes,effect,relics,reward,report} from '../trip/content.mjs?v=2.10.1';

const box=(cls,...kids)=>h('div',{class:cls},kids);
const button=(cls,onclick,...kids)=>h('button',{class:cls,type:'button',onclick},kids);
const title=t=>h('b',{},t),sub=t=>h('small',{},t),money=n=>fmt(n)+' ЛК';
const cls=id=>'xp-tier'+Math.floor(id/12);
const describe=n=>n.deal!=null?encounters[Math.floor(n.deal/2)][1]+' · '+encounters[Math.floor(n.deal/2)][3+n.deal%2]:n.insured?'Половина целых ЛК в сейфе':n.buy!=null?'Покупка · '+items[n.buy]:
 n.item!=null?n.combo>=0?'Рецепт · '+recipes[n.combo]:'Использовано · '+items[n.item]:
 all[n.event][0]+' · '+(n.hit?'успех':'неудача')+(n.loot!=null?' · '+items[n.loot]:'')+(n.egg>=0?' · 🥚 '+relics[n.egg]:'');
const guide=[
 'Нажмите на предмет в рюкзаке, чтобы посмотреть эффект или собрать рецепт. После первого, третьего и шестого шагов вам встретятся попутчики. У каждого есть два предложения за монеты. Сделка действует до следующего перехода.',
 'Выберите направление и ставку в виртуальных ЛК. В начале в пути 97% ставки. Выберите одну из двух дорог и действие. Зелёное число показывает сумму при успехе, красное — при ошибке.',
 'Нажмите номер этапа на карте, чтобы посмотреть обе дороги. На развилках можно вернуться с добычей. После восьмого перехода выход закроется до конца боя. При достижении лимита маршрута выплата автоматическая.',
 'Ошибка отнимает часть добычи и щит или сердце. Если кончатся жизни или в пути останется меньше 1 ЛК, поездка прервётся. В отеле после четвёртого перехода можно бесплатно отложить половину целых ЛК. Сейф выплачивается даже при поражении.',
 'Успех в пути даёт предмет или 15 монет за дубликат либо при полном рюкзаке. Лавка на 3-й и 6-й точках продаёт по одному предмету. Монеты действуют до конца поездки. Совместимые вещи можно объединять.',
 'До 5 сердец и 3 щитов. Щит сохраняет жизнь, но часть добычи всё равно теряется. Бонусы к шансу и остатку работают один ход. Пределы 96% и 90%. У лимита выплаты шанс может вырасти до 99%. Предметами можно снизить терпение босса до 1. Звезда в бою даёт +9 п.п. к шансу, уже учтено.',
 'Выше шанс — меньше прибавка при успехе. Расчёт в долях 1/10 000 ЛК, выплата целыми вниз. Предел и округления снижают возврат. Прогресс коллекции сохраняется при любом завершении.'
];
export async function mount(root,{app,initial}){
 if(!document.getElementById('trip-css'))document.head.append(h('link',{id:'trip-css',rel:'stylesheet',href:'assets/css/expedition.css?v=2.10.1'}));
 if(!initial)await app.refreshMe();
 let r=activeRound(app,'expedition'),z=r?.state.zone??0,busy=false,panel,disposed=false;
 const bet=betInput({app,key:'expedition',min:10,max:5000,value:100});
 const page=box('xp-page'),wrap=box('container stack xp',switcher('expedition'),page);
 root.append(wrap);
 function overlay(name,body){
   panel?.close();
   panel=drawer(box('xp stack',box('xp-row',h('h2',{},name),button('btn sm',()=>panel.close(),'Закрыть')),body));
 }
 async function book(){
   try{
    const {book:b}=await send('rpc_trip_book');
    if(disposed)return;
    const sections=[['events','Дорожные истории',all.slice(0,100),0],['secrets','Тайные места',all.slice(100,115),100],
      ['bosses','Побеждённые боссы',all.slice(115),115],['items','Предметы',items,0],['combos','Рецепты',recipes,0],['eggs','Сувениры',relics,0]];
    overlay('Паспорт',box('stack',title((b.runs||0)+' поездок · лучший результат ×'+(b.best||0)),sub('Открытия записываются при завершении поездки.'),
      sections.map(([k,label,data,offset])=>h('details',{class:'xp-box'},h('summary',{},label+' · '+(b[k]?.length||0)+' / '+data.length),
       data.map((v,i)=>box('xp-entry',sub(String(i+1).padStart(2,'0')),b[k]?.includes(i+offset)?box('',title(Array.isArray(v)?v[0]:v),
         sub(Array.isArray(v)?v[1]:k==='eggs'?'Секрет найден':effect(i,k==='combos'))):'● ● ●'))))));
   }catch(e){toast(e.message,'error')}
 }
 async function act(move){
   if(busy||disposed)return;
   busy=true;page.inert=true;page.setAttribute('aria-busy','true');
   const begin=move===undefined,prior=r;
   let completed=false;
   try{
    const args=begin?{p_bet:bet.get(),p_zone:z}:{p_round_id:r.id,p_seq:r.state.log.length,p_move:move};
    const data=await send(begin?'rpc_trip_start':'rpc_trip_move',{...args,p_idempotency_key:key('trip')});
    if(disposed)return;
    if(!begin&&move<6){
      const canvas=page.querySelector('canvas');
      if(prior.state.turn<8)await travel(canvas,z,prior.state.turn+1,Math.floor(move/3));
      else if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&canvas.animate){
        const hit=data.round.state.last.hit;
        await canvas.animate([{transform:'none'},{transform:hit?'scale(1.05) translateX(-6px)':'translateX(6px)',filter:hit?'brightness(1.35)':'sepia(.75)'},{transform:'none'}],{duration:280}).finished.catch(()=>{});
      }
    }
    if(disposed)return;
    r=data.round;
    completed=!begin&&(move===9||r.state.log.length===prior.state.log.length+1);
    app.me.activeRounds=[...(app.me.activeRounds||[]).filter(x=>x.game!=='expedition'),...(r.status==='active'?[r]:[])];
    app.setBalance(r.balance);
    if(r.status==='finished'&&!data.replayed)settle(app,r);
   }catch(e){
    if(disposed)return;
    toast(e.message,'error');
    try{await app.refreshMe();r=activeRound(app,'expedition');z=r?.state.zone??z}
    catch{clear(page,box('xp-box stack','Связь прервалась. Проверьте состояние поездки перед продолжением.',button('btn',()=>location.reload(),'Восстановить')));return}
   }finally{busy=false;page.inert=false;page.removeAttribute('aria-busy')}
   if(!disposed){
     draw();
     if(move<6||begin||r?.status==='finished')page.querySelector('.xp-status,.xp-scene')?.scrollIntoView({block:'start'});
     if(completed)result(prior.state,r,move);
   }
 }
 let popup;
 function closePopup(){popup?.close();popup?.remove();popup=null}
 function show(body){
   closePopup();
   const dialog=h('dialog',{class:'xp xp-popup','aria-labelledby':'xp-heading'},body);
   popup=dialog;document.body.append(dialog);
   dialog.addEventListener('close',()=>{dialog.remove();if(popup===dialog)popup=null},{once:true});
   dialog.showModal();
 }
 function guest(s){
   const id=visitor(s);
   if(id<0)return null;
   const [icon,name,line,...options]=encounters[id];
   return box('xp-box xp-stack xp-guest',box('xp-label','Встреча · у вас '+s.coins+' монет'),
     h('h2',{},icon+' '+name),h('p',{},line),box('xp-pair',[0,1].map(i=>{
       const k=id*2+i,reason=bargain(s,k),[cost,benefit]=deals[k];
       const b=button('xp-option',()=>{closePopup();act(15+i)},title(options[i]+' · '+cost+' мон.'),sub(benefit),reason&&sub(reason));
       b.disabled=!!reason;return b;
     })));
 }
 function badge(id,s){
   return box('xp-treasure '+cls(id),box('xp-symbol',symbols[id]),box('',sub(tiers[Math.floor(id/12)]+' · в рюкзаке'),title(items[id]),sub(effect(id)),s.bag.some(a=>a!==id&&a%20===id%20)&&title("🧪 Доступен рецепт «"+recipes[id%20]+"»")));
 }
 function changes(a,b){
   const parts=[];
   for(const [label,old,val,sign] of [
     ['ЛК',amount(a),amount(b),1],['♥',a.hp,b.hp,1],['щит',a.shield,b.shield,1],
     ['мон.',a.coins,b.coins,1],['босс',a.boss,b.boss,-1],['в сейфе',a.safe,b.safe,1],
     ['п.п. шанса',Math.min(30,a.bonus),Math.min(30,b.bonus),1],
     ['п.п. защиты',a.armor,b.armor,1]]){
     const n=val-old;
     if(!n||n<0&&label.startsWith('п.п.'))continue;
     parts.push(box(n*sign>0?'xp-good':'xp-bad',(n>0?'+':'−')+fmt(Math.abs(n))+' '+label));
   }
   return box('xp-deltas',parts.length?parts:sub('Показатели без изменений'));
 }
 function result(before,round,move){
   const s=round.state,n=s.last,done=round.status==='finished',step=move<6;
   let heading,icon,story,caption,choice,loot,extra;
   if(step){
     const [picture]=endings[n.event];
     icon=picture;heading=all[n.event][0];story=outcome(n);
     caption='Ход '+s.turn+'  /  '+(n.hit?'Успех':'Неудача')+'  ·  шанс '+n.chance+'%';
     choice='Ваш выбор — «'+all[n.event][n.mode+2]+'»';
     loot=n.loot;
     if(!n.hit&&before.shield)extra='Щит принял удар. Сердце осталось с вами.';
     if(n.hit&&n.event<115&&loot==null)extra=(before.bag.length>=4?'Рюкзак заполнен.':'Такая вещь уже есть.')+' Вместо предмета вы получили 15 монет.';
     if(n.event>=115&&s.boss===0)extra='Терпение закончилось. Босс подписал отчёт!';
   }else if(move===9){
     heading='Обратный рейс';icon='✈️';story='Стас уже стоит у ленты выдачи багажа. «Ну что, хоть этот чемодан наш?»';caption='Поездка завершена';
   }else if(n.deal!=null){
     const e=encounters[Math.floor(n.deal/2)];
     icon=e[0];heading=e[1];caption=e[3+n.deal%2];story=e[5+n.deal%2];
   }else if(n.buy!=null){
     icon='🐱';heading='Бусинка одобрила покупку';caption='Лавка · чек выдан';loot=n.buy;
     story=['Продавщица смахнула сдачу под прилавок. Пришлось доставать линейку.','Чек пока тёплый. Бусинка только что на нём спала.','На гарантийном талоне отпечаток лапы. Претензии принимаются до ужина.'][loot%3];
   }else if(n.insured){
     icon='🔐';heading='Деньги под защитой';caption='Отель · сейф';story='Ключ от сейфа зашит в подкладку. Даже если поездка сорвётся, вам вернут '+money(s.safe)+'.';
   }else{
     const mix=n.combo>=0;
     icon=mix?'🧪':symbols[n.item];heading=mix?recipes[n.combo]:items[n.item];caption=mix?'Рецепт сработал':'Предмет использован';
     story=mix?items[before.bag[Math.floor((move-20)/4)]]+' + '+items[before.bag[move%4]]+' → '+heading:flavour[n.item%12];
   }
   const next=done?{LOST:'Поездка прервана',WON:'Босс сдался',JACKPOT:'Максимальная выплата!',CASHED:'Вы дома'}[s.phase]:
     s.turn>=8?'Терпение босса · '+s.boss+' / 100':s.turn===7?'Последняя развилка перед боссом':s.turn===4&&!s.safe&&s.units>=20000?'Открыт сейф в отеле':([2,5].includes(s.turn)&&!s.bought?'Открыта лавка Бусинки':'В рюкзаке · '+s.bag.length+' / 4');
   const art=h('canvas',{width:384,height:148,'aria-hidden':'true'});
   render(art,z,before.turn,1,0,before.turn>=8?'boss':n.buy!=null?'shop':'',s.map[16]%2);
   const more=step&&!done?guest(s):null;
   const go=button('btn primary xp-go',closePopup,done?'К итогам поездки':more?'Продолжить без сделки':'Продолжить →');
   go.autofocus=true;
   show(box('xp-result',box('xp-postcard',art,box('xp-token',icon)),
    box('xp-stack xp-copy',box('xp-label '+(step&&!n.hit?'xp-bad':''),caption),h('h2',{id:'xp-heading'},heading),choice&&sub(choice),
     h('p',{},story),changes(before,s),extra&&sub(extra),
     loot!=null&&(done?sub('В коллекцию · '+items[loot]):badge(loot,s)),
     step&&n.egg>=0&&title('🥚 Тайный сувенир · '+relics[n.egg]),
     box('xp-row',sub(next),title((done?'Выплата ':'Всего ')+money(done?round.payout:amount(s)))),more),
     box('xp-popupfoot',go)));
   popup.scrollTop=0;
 }
 function inspect(s,index){
   const a=s.bag[index],next=structuredClone(s);
   advance(next,10+index);
   const useful=['hp','shield','coins','boss','bonus','armor'].some(k=>next[k]!==s[k]);
   const apply=button('btn primary',()=>{closePopup();act(10+index)},useful?'Применить':'Освободить место');
   const keep=button('btn',closePopup,'Оставить');
   keep.autofocus=true;
   show(box('xp-stack xp-copy',box('xp-label','Рюкзак · ячейка '+(index+1)),
    h('h2',{id:'xp-heading'},symbols[a]+' '+items[a]),sub(tiers[Math.floor(a/12)]+' · '+effect(a)),
    changes(s,next),h('p',{},useful?'После применения предмет исчезнет.':'Сейчас вещь не даст эффекта. Можно освободить ячейку или оставить её для рецепта.'),
    s.bag.map((b,j)=>j!==index&&a%20===b%20?button('xp-option xp-mix',()=>{closePopup();act(20+4*index+j)},title('Смешать с «'+items[b]+'»'),sub(recipes[a%20]+' · '+effect(a%20,true))):null),
    box('xp-pair',keep,apply)));
 }
 function inventory(s){
   const pair=s.bag.some((a,i)=>s.bag.some((b,j)=>i<j&&a%20===b%20));
   return box('xp-belt',box('xp-row',title('🎒 Рюкзак · '+s.bag.length+'/4'),pair&&sub('Есть рецепт!'),sub('🪙 '+s.coins+' мон.')),
    box('xp-slots',Array.from({length:4},(_,i)=>{
      const a=s.bag[i];
      if(a==null)return box('xp-empty',sub('＋'),sub('Пусто'));
      const mix=s.bag.some((b,j)=>j!==i&&a%20===b%20);
      return button('xp-slot '+cls(a)+(mix?' xp-match':''),()=>inspect(s,i),
       box('xp-icon',symbols[a]),box('xp-slotcopy',title(items[a]),sub(mix?'🧪 Рецепт':effect(a))));
    })),
    s.bonus||s.armor?sub('На ход · шанс +'+Math.min(30,s.bonus)+' п.п. · остаток +'+s.armor+' п.п.'):null);
 }
 function market(s){
   if(![2,5].includes(s.turn)||s.bought)return null;
   return box('xp-box xp-stack',title('Лавка Бусинки'),sub('Одна покупка до следующего хода'),
     [0,1,2].map(i=>{
       const a=shop(s,i),cost=price(a),why=s.bag.includes(a)?'Уже есть':s.bag.length>=4?'Рюкзак полон':s.coins<cost?'Мало монет':'';
       const b=button('xp-option '+cls(a),()=>act(6+i),box('xp-row',title(symbols[a]+' '+items[a]),sub(cost+' мон.')),sub(effect(a)),why&&sub(why));
       b.disabled=!!why;return b;
     }));
 }
 function previewLoot(s,m){
   const id=findLoot(s,m);
   if(s.bag.length===4||s.bag.includes(id))return sub('Вместо предмета · +15 монет');
   const pair=s.bag.some(a=>a%20===id%20);
   return sub(symbols[id]+' '+items[id]+(pair?' · 🧪 в пару':''));
 }
 function path(s,lane){
   const id=event(s,lane),[name,text,...moves]=all[id],fight=s.turn>=8;
   return box('xp-box xp-road xp-stack',box('xp-label',fight?'Финальная встреча':id>=100?'✦ Секретный ход':lane?'Нижняя дорога':'Верхняя дорога'),
     h('h2',{},endings[id][0]+' '+name),h('p',{},text),
     fight?box('xp-stack',title('Терпение · '+s.boss+' / 100'),h('progress',{value:s.boss,max:100})):
       sub('При успехе · '+reward[id%5]+' и находка'),
     moves.map((label,i)=>{
       const m=lane*3+i,{chance,win,lose}=odds(s,m);
       return button('xp-option',()=>act(m),
        box('xp-row',title((fight&&weak(s)===i?'★ ':'')+label),h('strong',{},chance+'%')),
        box('xp-row',h('span',{class:'xp-good'},'✓ '+money(s.safe+Math.floor(win/1e4))),h('span',{class:'xp-bad'},'× '+money(s.safe+Math.floor(lose/1e4)))),
        fight?sub('−'+[25,35,50][i]+' терпения при успехе'):previewLoot(s,m));
     }));
 }
 function draw(){
  const s=r?.state,t=s?.turn||0,finished=r?.status==='finished',fight=t>=8;
  const canvas=h('canvas',{width:384,height:148,'aria-label':'Путешественник с чемоданом · '+places[z]});
  render(canvas,z,t,1,0,fight?'boss':[2,5].includes(t)?'shop':'',s?s.map[16]%2:0);
  const top=box('xp-row xp-top',box('',box('xp-label','LUZBET   /   ЭКСПЕДИЦИЯ'),h('h1',{},'Командировка за свой счёт')),
    box('xp-tools',button('btn sm',()=>overlay('Как играть',guide.map(x=>h('p',{},x))),'Правила'),button('btn sm',book,'Паспорт')));
  const scene=box('xp-scene',canvas,box('xp-sign',places[z]+'   /   '+(s?fight?'Босс':'Этап '+Math.min(8,t+1)+' из 8':'Рейс 0'+(z+1))));
  if(!s){
   clear(page,top,box('xp-layout',box('xp-stack',scene,box('xp-box xp-stack',box('xp-label','Служебное задание'),h('h2',{},missions[z]),
    h('p',{},'«Бюджет на поездку не выделили. Зато согласовали вам вид из окна». — Стас'),
    sub('8 развилок  ·  2 лавки  ·  1 босс  ·  46 достижений'),
    app.me.seed?h('details',{},h('summary',{},'Проверка честности'),h('code',{class:'xp-hash'},app.me.seed.serverSeedHash)):null)),
    box('xp-box xp-stack',box('xp-label','Куда летим?'),places.map((p,i)=>button('xp-zone'+(i===z?' on':''),()=>{z=i;draw()},
     sub('0'+(i+1)),title(p),sub(['Легко','Средне','Сложно','Экстрим','Безумие'][i]),title('×'+caps[i]))),
     bet.el,button('btn primary lg',()=>act(),'В путь за '+money(bet.get())),
     sub('×'+caps[z]+' — предел выплаты. Можно потерять всю ставку. RTP ≤97%.'))));
   const b=page.querySelector('.primary');
   bet.el.oninput=bet.el.onchange=bet.el.onclick=()=>queueMicrotask(()=>{b.textContent='В путь за '+money(Math.min(5000,Math.max(10,Math.floor(+bet.el.querySelector('input').value||0))))});
   return;
  }
  const preview=i=>{
    const ids=i===8?[115+z*2+s.map[16]%2]:s.route.slice(i*2,i*2+2);
    overlay(i===8?'Финальная встреча':'Развилка '+(i+1),ids.map(id=>box('xp-box xp-stack',title(all[id][0]),all[id][1],sub(i===8?'До победы или поражения':reward[id%5]))));
  };
  const route=box('xp-track',Array.from({length:9},(_,i)=>button(i<Math.min(t,8)?'taken':i===Math.min(t,8)?'now':'',()=>preview(i),i===8?'♛':[2,5].includes(i)?'🐾':i===4?'⚑':i+1)));
  const log=button('btn sm',()=>overlay('Путевой лист',s.log.map(n=>box('xp-box',describe(n),n.event!=null?sub(' · '+all[n.event][2+n.mode]+' · '+n.chance+'% · '+outcome(n)):null))),'История ходов');
  if(finished){
    clear(page,top,box('xp-layout',scene,box('xp-box xp-stack',box('xp-label','Авансовый отчёт'),h('h2',{},
     {LOST:'Поездка прервана',WON:'Босс сдался!',CASHED:'Вы дома',JACKPOT:'Куш! Лимит маршрута'}[s.phase]),
     box('xp-total',money(r.payout)),title('Итог '+(r.payout>r.bet?'+':'')+money(r.payout-r.bet)),
     sub('Ставка '+money(r.bet)+' · '+t+' ходов · сейф '+money(s.safe)),
     h('p',{},report[r.payout>r.bet?s.map[0]%3:3+s.map[0]%2]),s.last&&sub(describe(s.last)),log,
     button('btn primary',()=>{r=null;draw()},'К выбору маршрута'),fairBadge(r))));
    return;
  }
  const status=box('xp-status',box('',sub('Добыча с сейфом'),box('xp-total',money(amount(s)))),
    box('',sub('Жизни · щиты'),title('♥'.repeat(s.hp)+'  ◈ '+s.shield)),
    box('',sub('В сейфе'),title(money(s.safe))),box('',sub('Ставка'),title(money(r.bet))));
  const cash=!fight&&t?button('btn primary',()=>act(9),'Домой с '+money(amount(s))):null;
  clear(page,top,status,inventory(s),box('xp-layout xp-playing',box('xp-stack',scene,route,

    t===7?title('Последний выход. Следующий ход ведёт к боссу.'):null,
    box(fight?'xp-stack':'xp-pair',path(s,0),!fight&&path(s,1))),
   box('xp-stack',cash,t===4&&!s.safe&&s.units>=20000?button('btn',()=>act(14),'Отель · защитить '+money(Math.floor(s.units/20000))):null,
    guest(s),market(s),box('xp-box xp-stack',title('Предел ×'+caps[z]),sub('✓ при успехе · × при ошибке. Суммы включают сейф.'),
     sub(fight?'★ Уязвимость босса. Отступить уже нельзя.':'Выберите дорогу и действие. Щит спасает сердце, но не деньги.'),log,fairBadge(r)))));
 }
 draw();
 return ()=>{disposed=true;closePopup();panel?.close()};
}
