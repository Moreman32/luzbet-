import {percentile as die,paintDie,spinDie} from '../trip/dice.mjs?v=2.10.5';
import {outcome,endings,symbols,tiers,encounters,flavour} from '../trip/stories.mjs?v=2.10.2';
import {h,clear,fmt,toast,betInput,send,key,activeRound,settle,fairBadge,switcher} from './game-kit.js?v=2.9.1';
import {drawer} from '../ui.js?v=2.9.1';
import {render,travel} from '../trip/scene.mjs?v=2.10.3';
import {findLoot,advance,visitor,deals,bargain,caps,amount,shop,price,odds,event,weak} from '../trip/engine.mjs?v=2.10.5';
import {places,missions,all,items,recipes,effect,relics,reward,report} from '../trip/content.mjs?v=2.10.2';

const box=(cls,...kids)=>h('div',{class:cls},kids);
const button=(cls,onclick,...kids)=>h('button',{class:cls,type:'button',onclick},kids);
const title=t=>h('b',{},t),sub=t=>h('small',{},t),money=n=>fmt(n)+' ЛК';
function net(total,bet){
 const n=total-bet;
 return h('span',{class:'xp-net '+(n>0?'xp-good':n<0?'xp-bad':'')},n===0?'При своих':(n>0?'+':'−')+money(Math.abs(n))+' к ставке');
}
const cls=id=>'xp-tier'+Math.floor(id/12);
const describe=n=>n.deal!=null?encounters[Math.floor(n.deal/2)][1]+' · '+encounters[Math.floor(n.deal/2)][3+n.deal%2]:n.insured?'Половина целых ЛК в сейфе':n.buy!=null?'Покупка · '+items[n.buy]:
 n.item!=null?n.combo>=0?'Рецепт · '+recipes[n.combo]:'Использовано · '+items[n.item]:
 all[n.event][0]+' · '+(n.hit?'успех':'неудача')+(n.loot!=null?' · '+items[n.loot]:'')+(n.egg>=0?' · 🥚 '+relics[n.egg]:'');
// The server compares a 0..9999 draw to chance * 100. Show the same draw as a high-roll check.

const check=n=>'Выпало '+die(n)+' · нужно '+(101-n.chance)+' или больше';
const guide=[
 'В Пафосе с запасом жизней провал оставляет 68–77% добычи до бонусов. Последнее сердце без щита при провале завершает поездку.',
 'Пройдите восемь развилок и убедите босса. После любого из первых семи шагов можно забрать добычу и уехать. На старте у вас 97% ставки.',
 'На каждой развилке две истории. Меняйте дорогу бесплатно. Нажмите на действие, чтобы бросить кость от 1 до 100. Например, при шансе 80% подходят числа от 21 до 100. Справа на кнопке показана вся добыча после успешного хода. Процент относится к одному броску.',
 'Золотые монеты нужны для покупок в пути. Коснитесь предмета в рюкзаке, чтобы использовать его или собрать рецепт. Попутчики после первого, третьего и шестого шагов ждут до следующего перехода.',
 'Нажмите сегмент маршрута, чтобы разведать развилку. На развилках можно вернуться с добычей. После восьмого перехода выход закроется до конца боя. При достижении лимита маршрута выплата автоматическая.',
 'Ошибка отнимает часть добычи и щит или сердце. Если кончатся жизни или в пути останется меньше 1 ЛК, поездка прервётся. В отеле после четвёртого перехода можно бесплатно отложить половину целых ЛК. Сейф выплачивается даже при поражении.',
 'Успех в пути даёт предмет или 15 монет за дубликат либо при полном рюкзаке. Лавка на 3-й и 6-й точках продаёт по одному предмету. Монеты действуют до конца поездки. Совместимые вещи можно объединять.',
 'До 5 сердец и 3 щитов. Щит сохраняет жизнь, но часть добычи всё равно теряется. Бонусы к шансу и остатку работают один ход. Пределы 96% и 90%. У лимита выплаты шанс может вырасти до 99%. Предметами можно снизить терпение босса до 1. Звезда в бою даёт +9 п.п. к шансу, уже учтено.',
 'Выше шанс — меньше прибавка при успехе. Расчёт в долях 1/10 000 ЛК, выплата целыми вниз. Предел и округления снижают возврат. Прогресс коллекции сохраняется при любом завершении.'
];
export async function mount(root,{app,initial}){
 if(!document.getElementById('trip-css'))document.head.append(h('link',{id:'trip-css',rel:'stylesheet',href:'assets/css/expedition.css?v=2.10.5'}));
 if(!initial)await app.refreshMe();
 let selected=0;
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
 let roll;
 function lockMap(){
   for(const node of page.querySelectorAll('.xp-map,.xp-status'))node.inert=true;
 }
 function rolling(move){
   const {chance,id,mode}=odds(r.state,move);
   const area=page.querySelector('.xp-fork');
   const canvas=h('canvas',{width:400,height:400,'aria-hidden':'true'});
   const skip=button('xp-skip',()=>{},'Пропустить вращение');
   const stage=box('xp-stage',box('xp-label',all[id][mode+2]),
     box('xp-target','Нужно '+(101-chance)+' или больше'),
     box('xp-gem',canvas),box('xp-verdict','Бросок…'));
   lockMap();
   clear(area,stage,skip);
   stage.scrollIntoView({block:'nearest',behavior:'instant'});
   skip.focus({preventScroll:true});
   const animation=spinDie(canvas,skip);
   animation.ended.then(()=>{if(skip.isConnected)skip.textContent='Ждём результат…'});
   return {...animation,canvas,stage};
 }
 async function act(move){
   if(busy||disposed)return;
   closePopup();
   busy=true;
   const begin=move===undefined,prior=r;
   if(move<6)roll=rolling(move);
   else{page.inert=true;page.setAttribute('aria-busy','true')}
   let completed=false;
   try{
    const args=begin?{p_bet:bet.get(),p_zone:z}:{p_round_id:r.id,p_seq:r.state.log.length,p_move:move};
    const data=await send(begin?'rpc_trip_start':'rpc_trip_move',{...args,p_idempotency_key:key('trip')});
    if(disposed)return;
    if(roll)await roll.land(die(data.round.state.last));
    if(disposed)return;
    r=data.round;
    if(begin||move<6)selected=0;
    completed=!begin&&(move===9||r.state.log.length===prior.state.log.length+1);
    app.me.activeRounds=[...(app.me.activeRounds||[]).filter(x=>x.game!=='expedition'),...(r.status==='active'?[r]:[])];
    app.setBalance(r.balance);
    if(r.status==='finished'&&!data.replayed)settle(app,r);
   }catch(e){
    if(disposed)return;
    toast(e.message,'error');
    try{await app.refreshMe();r=activeRound(app,'expedition');z=r?.state.zone??z}
    catch{clear(page,box('xp-box stack','Связь прервалась. Проверьте состояние поездки перед продолжением.',button('btn',()=>location.reload(),'Восстановить')));return}
   }finally{roll?.stop();busy=false;page.inert=false;page.removeAttribute('aria-busy')}
   if(!disposed){
     if(completed)result(prior.state,r,move);
     else{
       draw();
       if(begin)page.scrollIntoView({block:'start'});
     }
   }
   roll=null;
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
     story=outcome(n);
     choice='«'+all[n.event][n.mode+2]+'»';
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
   const area=page.querySelector('.xp-fork');
   lockMap();
   const stage=step?roll.stage:box('xp-note',box('xp-label',caption),h('h2',{},icon+' '+heading));
   if(step){
     const score=die(n);
     paintDie(roll.canvas,1,score,n.hit);
     stage.classList.add(n.hit?'won':'miss');
     const verdict=stage.querySelector('.xp-verdict');
     verdict.textContent=n.hit?'Успех · '+score+' из 100':'Неудача · '+score+' из 100';
     stage.setAttribute('aria-label',choice+' · '+check(n)+' · '+verdict.textContent);
     stage.setAttribute('role','img');
   }
   const go=button('btn primary xp-go',async()=>{
     if(busy||disposed)return;
     busy=true;go.disabled=true;
     try{
       if(step&&before.turn<8)await travel(page.querySelector('.xp-scene canvas'),z,before.turn+1,Math.floor(move/3));
     }finally{
       busy=false;
       if(!disposed){
         draw();
         if(step||done)page.scrollIntoView({block:'start',behavior:'instant'});
         const focus=page.querySelector('.xp-story h2,.xp-total,.xp-fork h2');
         if(focus){focus.tabIndex=-1;focus.focus({preventScroll:true})}
       }
     }
   },done?'К итогам поездки':step&&s.turn<8?'К этапу '+(s.turn+1)+' →':step&&s.turn===8?'К боссу →':'Продолжить →');
   const narrative=box('xp-after',h('p',{},story),changes(before,s),extra&&sub(extra),
     loot!=null&&box('xp-found',box('xp-symbol',symbols[loot]),box('',title(items[loot]),sub(done?'В коллекцию':effect(loot).replace('п.п. к остатку','п.п. к сохранению добычи').replace('п.п. к шансу','п.п. к шансу успеха')))),
     step&&n.egg>=0&&title('✦ Сувенир · '+relics[n.egg]),go);
   clear(area,stage,narrative);
   area.setAttribute('aria-live','polite');
   const map=page.querySelector('.xp-map');
   map.querySelector('.xp-journey').replaceWith(journey(s,()=>{}));
   map.querySelector('.xp-belt').replaceWith(inventory(s));
   map.querySelector('.xp-stop')?.remove();
   map.querySelector(':scope > small')?.remove();
   map.querySelector('.xp-sign').textContent=places[z];
   const status=page.querySelector('.xp-status');
   clear(status,box('',sub(done?'Выплата':'Добыча'),title(money(done?round.payout:amount(s))),net(done?round.payout:amount(s),round.bet)),
     box('xp-life',title('♥'.repeat(s.hp)),s.shield?sub('🛡 '+s.shield):null),
     s.safe?sub('🔒 '+fmt(s.safe)):null);
   go.focus({preventScroll:true});
   area.scrollIntoView({block:'nearest',behavior:'instant'});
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
   return box('xp-belt',title('Рюкзак'),
    Array.from({length:4},(_,i)=>{
      const a=s.bag[i];
      if(a==null)return box('xp-empty','·');
      const mix=s.bag.some((b,j)=>j!==i&&a%20===b%20);
      const tip=items[a]+' · '+effect(a)+(mix?' · Есть рецепт':'');
      return h('button',{type:'button',class:'xp-slot '+cls(a)+(mix?' xp-match':''),title:tip,'aria-label':tip,onclick:()=>inspect(s,i)},symbols[a]);
    }),sub('🪙 '+s.coins));
 }
 function stop(s){
   const id=visitor(s);
   const visit=(name,body)=>show(box('xp-copy xp-stack',box('xp-row',h('h2',{id:'xp-heading'},name),button('btn sm',closePopup,'Закрыть')),body));
   if(id>=0)return button('xp-stop',()=>visit('Попутчик',guest(s)),encounters[id][0]+' '+encounters[id][1]+' ›');
   if([2,5].includes(s.turn)&&!s.bought)return button('xp-stop',()=>visit('Лавка Бусинки',market(s)),'🐾 Лавка Бусинки ›');
   if(s.turn===4&&!s.safe&&s.units>=20000)return button('xp-stop',()=>visit('Сейф в отеле',box('xp-stack',h('p',{},'Половину целых ЛК можно защитить бесплатно. Эта сумма перестанет расти и останется у вас даже при поражении.'),button('btn primary',()=>act(14),'Защитить '+money(Math.floor(s.units/20000))))),'🔑 Сейф в отеле ›');
   return null;
 }
 function market(s){
   if(![2,5].includes(s.turn)||s.bought)return null;
   return box('xp-stack',sub('Одна покупка · у вас '+s.coins+' монет'),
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
 function roadside(s){
   if(s.turn>=8)return 'boss';
   const id=visitor(s);
   if(id>=0)return id;
   if([2,5].includes(s.turn)&&!s.bought)return 'shop';
   if(s.turn===4&&!s.safe&&s.units>=20000)return 'safe';
   return 'cache';
 }
 function fork(s){
   const fight=s.turn>=8,area=box('xp-fork');
   function paint(){
     const lane=fight?0:selected;
     const id=event(s,lane),[name,text,...moves]=all[id];
     const other=event(s,1-lane);
     const route=fight?null:button('xp-switch',()=>{
       selected=1-lane;paint();area.querySelector('.xp-switch').focus({preventScroll:true});
     },'⇄  '+(other>=100?'Тайный путь':'Сменить путь')+' · '+all[other][0]);
     const left=s.safe+Math.floor(odds(s,lane*3).lose/1e4);
     const out=left===s.safe;
     const penalty=out?'Провал завершит поездку · выплата '+money(s.safe):
       'Провал • −1 '+(s.shield?'щит':'♥')+' и −'+money(amount(s)-left)+' → останется '+money(left);
     const loot=h('details',{class:'xp-prizes'},h('summary',{},'Находки на этом пути'),
       moves.map((label,i)=>box('xp-row',sub(label),previewLoot(s,lane*3+i))));
     const gift=[s.hp<5?'+1 ♥':'', '+30 монет',s.shield<3?'+1 щит':'',
       s.boss>1?'−'+Math.min(s.boss-1,8)+' боссу':'',(s.hp<5?'+1 ♥ и ':'')+'10 монет'][id%5];
     clear(area,box('xp-story',box('xp-row',box('xp-label',fight?'Финальная встреча':id>=100?'Тайная тропа':'Путь '+(lane+1)+' из 2'),route),
       h('h2',{},endings[id][0]+' '+name),h('p',{class:'xp-intro'},text)),
       box('xp-row xp-prompt',title(fight?'Сведите терпение к нулю':s.turn?'Шанс на этот ход':'Выберите действие'),sub(fight?'★ Слабое место':gift?'Бонус · '+gift:'')),
       box('xp-road',moves.map((label,i)=>{
         const m=lane*3+i,{chance,win}=odds(s,m);
         const total=s.safe+Math.floor(win/1e4);
         const secret=id<100&&[2,11,18].includes(id%20)&&i===id%3;
         const hint=secret?'✦ Сувенир при успехе':fight?'−'+Math.min(s.boss,[25,35,50][i])+' терпения':['Осторожно','Смело','Рискованно'][i];
         return button('xp-pick',()=>act(m),
           box('xp-chance',title(chance+'%'),sub('шанс')),
           box('xp-decision',title((fight&&weak(s)===i?'★ ':'')+label),sub(hint)),
           box('xp-gain',title(money(total)),sub('при успехе')));
       })),box('xp-danger',penalty),
       !fight&&loot,
       s.turn===7?title('Последний выход перед боем'):null,
       !fight&&s.turn?button('xp-home',()=>act(9),'Уехать сейчас · '+money(amount(s))):null);
   }
   paint();return area;
 }
 function journey(s,preview){
   const t=Math.min(s.turn,8),fight=t===8;
   const hint=['Дальше — попутчик','Дальше — лавка','Дальше — попутчик','Дальше — сейф','Дальше — лавка','Дальше — попутчик','До босса 2 шага','Дальше — босс'];
   return box('xp-journey',box('xp-row',title(fight?'Терпение босса':('Пройдено '+t+' из 8')),sub(fight?s.boss+' / 100':hint[t])),
     fight?h('progress',{value:s.boss,max:100,'aria-label':'Терпение босса'}):
     box('xp-track',Array.from({length:8},(_,i)=>h('button',{type:'button',class:i<t?'taken':i===t?'now':'',
       'aria-label':'Этап '+(i+1),'aria-current':i===t?'step':null,onclick:()=>preview(i)},i<t?'✓':i+1)),
       h('button',{type:'button','aria-label':'Босс',onclick:()=>preview(8)},'♛')));
 }
 function draw(){
  const s=r?.state,t=s?.turn||0,finished=r?.status==='finished',fight=t>=8;
  const canvas=h('canvas',{width:384,height:148,'aria-label':'Путешественник с чемоданом · '+places[z]});
  render(canvas,z,t,1,0,s&&!finished?roadside(s):'',s?s.map[16]%2:0,!s);
  const top=box('xp-row xp-top',box('',box('xp-label','LUZBET   /   ЭКСПЕДИЦИЯ'),h('h1',{},'Командировка за свой счёт')),
    box('xp-tools',button('btn sm',()=>overlay('Как играть',guide.map(x=>h('p',{},x))),'Правила'),button('btn sm',book,'Паспорт')));
  page.classList.toggle('xp-active',!!s&&!finished);
  const scene=box('xp-scene',canvas,box('xp-sign',places[z]+(s&&!finished?(fight?'   /   Босс':'   /   Этап '+(t+1)) :'')));
  if(!s){
   const difficulty=['Для старта','Средне','Сложно','Экстрим','Безумие'];
   const city=h('select',{class:'xp-city','aria-label':'Куда летим?',onchange:e=>{z=Number(e.target.value);draw();page.querySelector('.xp-city').focus({preventScroll:true})}},
     places.map((name,i)=>h('option',{value:i,selected:i===z},name+' · '+difficulty[i]+' · до ×'+caps[i])));
   clear(page,top,box('xp-layout xp-launch',box('xp-stack',scene,box('xp-box xp-stack',box('xp-label',places[z]+'   /   Задание'),h('h2',{},missions[z]),

    h('p',{},'Пройдите 8 развилок и перехитрите босса или заберите добычу по пути.'),
    sub(z===0?'Выберите действие для броска. В Пафосе ошибки стоят дешевле. Берегите последнее сердце.':'Чем ниже шанс, тем больше награда. Ошибка стоит сердца и части добычи.'),
    app.me.seed?h('details',{},h('summary',{},'Проверка честности'),h('code',{class:'xp-hash'},app.me.seed.serverSeedHash)):null)),
    box('xp-box xp-stack',box('xp-label','Куда летим?'),city,places.map((p,i)=>button('xp-zone'+(i===z?' on':''),()=>{z=i;draw()},
     title(i===z?'◆':'◇'),title(p),sub(difficulty[i]),title('×'+caps[i]))),
     bet.el,button('btn primary lg',()=>act(),'В путь за '+money(bet.get())),
     sub('На старте 97% ставки. Можно потерять всё. RTP ≤97%.'))));
   const b=page.querySelector('.primary');
   bet.el.oninput=bet.el.onchange=bet.el.onclick=()=>queueMicrotask(()=>{b.textContent='В путь за '+money(Math.min(5000,Math.max(10,Math.floor(+bet.el.querySelector('input').value||0))))});
   return;
  }
  const preview=i=>{
    const ids=i===8?[115+z*2+s.map[16]%2]:s.route.slice(i*2,i*2+2);
    overlay(i===8?'Финальная встреча':'Развилка '+(i+1),ids.map(id=>box('xp-box xp-stack',title(all[id][0]),all[id][1],sub(i===8?'До победы или поражения':reward[id%5]))));
  };

  const log=button('btn sm',()=>overlay('Путевой лист',s.log.map(n=>box('xp-box',describe(n),n.event!=null?sub(' · '+all[n.event][2+n.mode]+' · '+n.chance+'% · '+(n.roll!=null?check(n)+' · ':'')+outcome(n)):null))),'История ходов');
  if(finished){
    clear(page,top,box('xp-layout',scene,box('xp-box xp-stack',box('xp-label','Авансовый отчёт'),h('h2',{},
     {LOST:'Поездка прервана',WON:'Босс сдался!',CASHED:'Вы дома',JACKPOT:'Куш! Лимит маршрута'}[s.phase]),
     box('xp-total',money(r.payout)),title(r.payout===r.bet?'Вернули ставку':(r.payout>r.bet?'Прибыль ':'Потеря ')+money(Math.abs(r.payout-r.bet))),
     sub('Ставка '+money(r.bet)+' · сейф '+money(s.safe)),title('Пройдено '+Math.min(t,8)+' из 8'+(t>8?' · раундов с боссом '+(t-8):'')),
     h('p',{},report[r.payout>r.bet?s.map[0]%3:3+s.map[0]%2]),s.last&&sub(describe(s.last)),log,
     button('btn primary',()=>{r=null;draw()},'К выбору маршрута'),fairBadge(r))));
    return;
  }
  const available=stop(s);
  const info=()=>overlay('Поездка',box('xp-stack',title(missions[z]),
    sub('Ставка '+money(r.bet)+' · предел ×'+caps[z]+' · сейф '+money(s.safe)),
    log,button('btn',book,'Паспорт'),button('btn',()=>overlay('Как играть',guide.map(x=>h('p',{},x))),'Правила'),fairBadge(r)));
  const status=box('xp-status',box('',sub('Добыча'),title(money(amount(s))),t?net(amount(s),r.bet):h('span',{class:'xp-net'},'Ставка '+money(r.bet)),s.safe?sub('🔒 '+fmt(s.safe)):null),
    box('xp-life',title('♥'.repeat(s.hp)),s.shield?sub('🛡 '+s.shield):null),button('xp-info',info,'Журнал'));
  clear(page,status,box('xp-board',
    box('xp-map',scene,journey(s,preview),available,box('xp-gear',inventory(s)),
      s.bonus||s.armor?sub(['Следующий ход',s.bonus?'шанс +'+Math.min(30,s.bonus)+' п.п.':'',s.armor?'защита +'+s.armor+' п.п.':''].filter(Boolean).join(' · ')):null),
    fork(s)));
 }
 draw();
 return ()=>{disposed=true;roll?.stop();closePopup();panel?.close()};
}
