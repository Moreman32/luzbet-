import {h,clear,fmt,toast,betInput,send,key,activeRound,settle,fairBadge,switcher} from './game-kit.js?v=2.9.1';
import {drawer} from '../ui.js?v=2.9.1';
import {render,travel} from '../trip/scene.mjs?v=2.10.0';
import {caps,amount,shop,price,odds,event,weak} from '../trip/engine.mjs?v=2.10.0';
import {places,missions,all,items,recipes,effect,relics,reward,report} from '../trip/content.mjs?v=2.10.0';

const box=(cls,...kids)=>h('div',{class:cls},kids);
const button=(cls,onclick,...kids)=>h('button',{class:cls,type:'button',onclick},kids);
const title=t=>h('b',{},t),sub=t=>h('small',{},t),money=n=>fmt(n)+' ЛК';
const cls=id=>'xp-tier'+Math.floor(id/12);
const describe=n=>n.insured?'Половина целых ЛК в сейфе':n.buy!=null?'Покупка · '+items[n.buy]:
 n.item!=null?n.combo>=0?'Рецепт · '+recipes[n.combo]:'Использовано · '+items[n.item]:
 all[n.event][0]+' · '+(n.hit?'успех':'неудача')+(n.loot!=null?' · '+items[n.loot]:'')+(n.egg>=0?' · 🥚 '+relics[n.egg]:'');
const guide=[
 'Выберите направление и ставку в виртуальных ЛК. В начале в пути 97% ставки. Выберите одну из двух дорог и действие. Зелёное число показывает сумму при успехе, красное — при ошибке.',
 'Нажмите номер этапа на карте, чтобы посмотреть обе дороги. На развилках можно вернуться с добычей. После восьмого перехода выход закроется до конца боя. При достижении лимита маршрута выплата автоматическая.',
 'Ошибка отнимает часть добычи и щит или сердце. Если кончатся жизни или в пути останется меньше 1 ЛК, поездка прервётся. В отеле после четвёртого перехода можно бесплатно отложить половину целых ЛК. Сейф выплачивается даже при поражении.',
 'Успех в пути даёт предмет или 15 монет за дубликат либо при полном рюкзаке. Лавка на 3-й и 6-й точках продаёт по одному предмету. Монеты действуют до конца поездки. Совместимые вещи можно объединять.',
 'До 5 сердец и 3 щитов. Щит сохраняет жизнь, но часть добычи всё равно теряется. Бонусы к шансу и остатку работают один ход. Пределы 96% и 90%. У лимита выплаты шанс может вырасти до 99%. Предметами можно снизить терпение босса до 1. Звезда в бою даёт +9 п.п. к шансу, уже учтено.',
 'Выше шанс — меньше прибавка при успехе. Расчёт в долях 1/10 000 ЛК, выплата целыми вниз. Предел и округления снижают возврат. Прогресс коллекции сохраняется при любом завершении.'
];
export async function mount(root,{app,initial}){
 if(!document.getElementById('trip-css'))document.head.append(h('link',{id:'trip-css',rel:'stylesheet',href:'assets/css/expedition.css?v=2.10.0'}));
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
     if(move<6||begin||r?.status==='finished')page.querySelector('.xp-status,.xp-scene')?.scrollIntoView({block:'nearest'});
   }
 }
 function inventory(s){
  const combos=[];
  const bag=s.bag.map((a,i)=>{
   s.bag.forEach((b,j)=>{
    if(i<j&&a%20===b%20)combos.push(button('xp-option xp-mix',()=>act(20+4*i+j),title('Соединить · '+recipes[a%20]),sub(items[a]+' + '+items[b]),sub(effect(a%20,true))));
   });
   return button('xp-option '+cls(a),()=>act(10+i),title(items[a]),sub(effect(a)),sub('Применить →'));
  });
  return box('xp-box xp-stack',box('xp-row',title('Рюкзак · '+bag.length+'/4'),sub(s.coins+' монет')),combos,
    bag.length?box('xp-pair',bag):sub('Здесь появятся находки. На развилках заглядывайте в рюкзак.'),
    s.bonus||s.armor?sub('На ход · шанс +'+Math.min(30,s.bonus)+' п.п. · остаток +'+s.armor+' п.п.'):null);
 }
 function market(s){
   if(![2,5].includes(s.turn)||s.bought)return null;
   return box('xp-box xp-stack',title('Лавка Бусинки'),sub('Одна покупка до следующего хода'),
     [0,1,2].map(i=>{
       const a=shop(s,i),cost=price(a),why=s.bag.includes(a)?'Уже есть':s.bag.length>=4?'Рюкзак полон':s.coins<cost?'Мало монет':'';
       const b=button('xp-option '+cls(a),()=>act(6+i),box('xp-row',title(items[a]),sub(cost+' мон.')),sub(effect(a)),why&&sub(why));
       b.disabled=!!why;return b;
     }));
 }
 function path(s,lane){
   const id=event(s,lane),[name,text,...moves]=all[id],fight=s.turn>=8;
   return box('xp-box xp-road xp-stack',box('xp-label',fight?'Финальная встреча':id>=100?'✦ Секретный ход':lane?'Нижняя дорога':'Верхняя дорога'),
     h('h2',{},name),h('p',{},text),
     fight?box('xp-stack',title('Терпение · '+s.boss+' / 100'),h('progress',{value:s.boss,max:100})):
       sub('При успехе · '+reward[id%5]+(lane&&s.map[s.turn*2+1]>=1800&&s.map[s.turn*2+1]<4000&&s.bag.length?' · парный предмет':'')),
     moves.map((label,i)=>{
       const m=lane*3+i,{chance,win,lose}=odds(s,m);
       return button('xp-option',()=>act(m),
        box('xp-row',title((fight&&weak(s)===i?'★ ':'')+label),h('strong',{},chance+'%')),
        box('xp-row',h('span',{class:'xp-good'},'✓ '+money(s.safe+Math.floor(win/1e4))),h('span',{class:'xp-bad'},'× '+money(s.safe+Math.floor(lose/1e4)))),
        fight?sub('−'+[25,35,50][i]+' терпения при успехе'):null);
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
  const log=button('btn sm',()=>overlay('Путевой лист',s.log.map(n=>box('xp-box',describe(n),n.event!=null?sub(' · '+all[n.event][2+n.mode]+' · '+n.chance+'%'):null))),'История ходов');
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
  clear(page,top,status,box('xp-layout',box('xp-stack',scene,route,
    s.last?box('xp-flash '+(s.last.hit===false?'xp-bad':'xp-good'),describe(s.last)):null,
    t===7?title('Последний выход. Следующий ход ведёт к боссу.'):null,
    box(fight?'xp-stack':'xp-pair',path(s,0),!fight&&path(s,1))),
   box('xp-stack',cash,t===4&&!s.safe&&s.units>=20000?button('btn',()=>act(14),'Отель · защитить '+money(Math.floor(s.units/20000))):null,
    inventory(s),market(s),box('xp-box xp-stack',title('Предел ×'+caps[z]),sub('✓ при успехе · × при ошибке. Суммы включают сейф.'),
     sub(fight?'★ Уязвимость босса. Отступить уже нельзя.':'Выберите дорогу и действие. Щит спасает сердце, но не деньги.'),log,fairBadge(r)))));
 }
 draw();
 return ()=>{disposed=true;panel?.close()};
}
