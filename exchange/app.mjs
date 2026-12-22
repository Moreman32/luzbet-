import {avatarEl} from '/assets/js/avatars.js?v=2.9.1'
import {titles} from './release/policy.mjs'
import {games,odds,points,rank,hiCounts} from './casino.mjs'
import {expansions,protectionLeft,dailyLeft,rebateBudget,premiumBudget} from './engine.mjs?v=2.9.16'
import {profitRate,day,reputation,matured,tiers,logos,modes,step,tier,sold,qty,unit,metrics,positionValue,quote,candles,funds,owned,local} from './model.mjs'
import {playCapital,clubPreview,clubBalance,playing,available,soloQuote,bankStatus,soloCapital,atBound,linked,horizons,stakes,prize,portfolioStats,tenderPrice,progress,badges,badgeFor,weekly} from './engine.mjs?v=2.9.16'

export async function mountMarket(root,bridge){
const $=q=>root.querySelector(q)
let section='#market',timer
const currentHash=()=>bridge?section:location.hash
function navigate(hash){
 if(!bridge){location.hash=hash;return}
 section='#'+hash.replace(/^#/,'')
 route()
}

const esc=x=>String(x??'').replace(/[&<>"']/g,v=>'&#'+v.charCodeAt(0)+';')
const lk=n=>funds(n)+' ЛК', sign=n=>(n>0?'+':'')+funds(n)
const pct=n=>(n>0?'+':'')+(100*n).toFixed(1).replace('.',',')+'%'
const delta=(n,txt=pct(n))=>'<span class="'+(n>0?'up':n<0?'down':'dim')+'">'+txt+'</span>'
const date=t=>local(t).slice(5)
const btn=(a,t,cl='',key='')=>'<button type="button" class="'+cl+'" data-act="'+a+'" data-key="'+key+'">'+t+'</button>'
const label=(t,v)=>'<div class="stat"><small>'+t+'</small><b>'+v+'</b></div>'
const note=t=>'<p class="dim">'+t+'</p>'
const grid=(...items)=>'<div class="grid">'+items.join('')+'</div>'
const block=(title,body,extra='')=>'<section><div class="bar"><h2>'+title+'</h2>'+extra+'</div>'+body+'</section>'
const row=(a,b,c='')=>'<div class="row"><div>'+a+'</div><div>'+b+'</div>'+(c?'<div>'+c+'</div>':'')+'</div>'
const marks=['M12 2v19M7 8h10M3 13q1 8 9 8t9-8M2 16l1-4 4 2m10 0 4-2 1 4M10 4h4',
'M2 9l5-6h10l5 6-10 12zM3 9h18M8 9l4-6 4 6-4 11z',
'M12 7a5 5 0 1 0 .1 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
'M2 20 10 5 18 20zM13 11l4-6 6 15H2M7 11l3 2 3-2',
'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M3 14Q-2 23 14 15T20 8M12 12h.2',
'M14 2 4 14h7l-1 8 10-13h-7z',
'M12 2l10 5v10l-10 5-10-5V7zM2 7l10 5 10-5M12 12v10',
'M2 6l6 5 4-8 4 8 6-5-3 12H5zM6 21h12']
function logo(c){
  return '<span class="logo l'+c.level+'" style="--brand:'+c.color+'"><svg viewBox="0 0 24 24"><path d="'+marks[logos.indexOf(c.logo)]+'"/></svg></span>'
}
const live=c=>playing(c,s.t)?'<span class="live" title="Владелец сейчас играет">● В игре</span>':''
const identity=c=>'<span class="identity">'+logo(c)+'<span><b>'+c.code+'</b>'+live(c)+'<small>'+esc(c.name)+'</small></span></span>'
const localClub=!!bridge||!!document.querySelector('meta[name=club]')
const site=!!bridge||document.querySelector('meta[name=club]')?.content==='site'
const exchangeFetch=bridge?.request??(site?(await import('./service/session.mjs')).exchangeFetch:fetch)
if(!site&&localClub&&location.hash.startsWith('#login=')){
  sessionStorage.clubToken=location.hash.slice(7)
  history.replaceState(null,'','/#casino')
}
const sessionHeaders=()=>localClub?{authorization:'Bearer '+sessionStorage.clubToken}:{}
function lobby(){
 const mine=owned(s,id)
 const icons=['◉','♠','↗','⚄','✦','↕','⠿','♞','⑩','◍']
 const resume=s.pending.map(x=>'<a class="tableLink" href="'+(site?'/exchange':'')+'/table.html?game='+x.game+'&code='+x.code+'">Продолжить · '+titles[x.game]+' · '+(x.code||'личные ЛК')+' →</a>').join('')
 return '<h1>Игры</h1>'+resume+note('Выберите источник ставки. Владелец получает 10% новой прибыли на вклады после восстановления убытков.')+
 '<div class="gameShelf">'+Object.entries(titles).map(([g,t],i)=>{
    const limit=mine?Math.min(mine.limits[g],Math.floor(mine.available/100)):0
    return '<section><span class="gameIcon">'+icons[i]+'</span><h2>'+t+'</h2><a class="tableLink" href="'+(site?'#/':'/table.html?game=')+g+'">Личные ЛК →</a>'+
      (limit?'<a class="tableLink fundsLink" href="'+(site?'/exchange':'')+'/table.html?game='+g+'&code='+mine.code+'">'+mine.code+' · до '+lk(limit*100)+' →</a>':mine?'<small>Вклады недоступны</small>':'')+'</section>'
 }).join('')+'</div>'
}
function terms(p){
 if(!localClub)return ''
 return '<label>Предел общей ставки за раунд, ЛК<input id="maxPlay" type="number" min="1" max="100000" value="'+(p?.limit||100)+'"></label>'+
 '<details><summary>Разрешённые игры</summary>'+Object.entries(titles).map(([g,t])=>'<label class="gamePermit"><input type="checkbox" name="permit" value="'+g+'" '+(!p||p.allowed?.includes(g)?'checked':'')+'> '+t+'</label>').join('')+'</details>'+note('Для всего вклада в этой компании. Действует наименьший лимит среди инвесторов. Запрет одного участника отключает игру для общего капитала.')
}
const readTerms=()=>localClub?{limit:Number($('#maxPlay').value),allowed:[...root.querySelectorAll('[name=permit]:checked')].map(x=>x.value)}:{}
function managementBoard(){
 if(!localClub)return ''
 const rows=s.list.map(c=>{
   const recent=(s.managedWeek||[]).filter(x=>x.code===c.code&&x.t>s.t-7*day)
   const result=recent.reduce((n,x)=>n+x.result,0),turnover=recent.reduce((n,x)=>n+x.stake,0)
   return {c,result,turnover,n:recent.length}
 }).filter(x=>x.n).sort((a,b)=>b.result-a.result)
 return block('Управляющие · 7 дней',rows.map(({c,result,turnover,n})=>row(esc(s.users[c.owner].name)+' · '+c.code,n+' игр · '+pct(result/turnover),delta(result,sign(result)+' ЛК'))).join('')||note('Здесь появятся первые результаты игры на вклады.'),'<small>Итог вкладчиков до компенсаций · % от оборота</small>')
}
function nativeControls(c){
  const n=c.poolLog?.length||0
  return (c.native?note('Идёт раунд · '+titles[c.native]):'')+'<a class="tableLink" href="#casino">К игровым столам →</a>'+row('Результат вкладов за всё время',sign((c.poolNet||0)-(c.managerPaid||0))+' ЛК')+row('Последние раунды в плюсе',(c.poolLog||[]).filter(x=>x.net>0).length+' из '+n)
}
const prefix=location.pathname.match(/^\/(duo|five|six)(?=\/|$)/)?.[0]||''
const duo=prefix==='/duo',club=localClub||['/five','/six'].includes(prefix),role='trader'+prefix
const roundRule='Ждём до недели. Сравним базовый курс перед первым игровым раундом начиная со следующей пятиминутки и в конце его интервала. Без раунда вернём ставку.'
let s,version,id=Number(sessionStorage.getItem(role)??(duo?1:0)),range=6,side='buy',n=1,selected='',busy=false,toastTimer,showAll=false
let enlarged=false,justOpened='',flash={}
const active=()=>s.list.filter(c=>!c.closed)
const company=()=>active().find(c=>c.code===selected)||active()[0]
const tab=()=>currentHash().slice(1).split('/')[0]||'market'
const who=()=>s.users[id]
function notice(t){
  $('#notice').textContent=t;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#notice').textContent='',4700)
}
const payoutQueue=[]
let showingPayout=false
function showPayout(){
  if((bridge&&!root.host.isConnected)||showingPayout||!payoutQueue.length||document.hidden||$('#dialog').open)return
  const {code,dividend:{pay,shares,personal}}=payoutQueue.shift()
  showingPayout=true
  const card=document.createElement('aside')
  card.className='payout-card'
  card.setAttribute('role','status')
  card.innerHTML='<button aria-label="Закрыть уведомление">×</button><small>✦ '+esc(code)+' · Спецдивиденды</small><strong>+'+lk(pay)+'</strong><span>Акций у вас — '+shares+' · '+(personal?'От директора':'Из комиссии')+'</span><a href="#portfolio">В портфель →</a>'
  $('#main').parentElement.append(card)
  const timer=setTimeout(close,8500)
  function close(){clearTimeout(timer);card.remove();showingPayout=false;showPayout()}
  card.querySelector('button').onclick=card.querySelector('a').onclick=close
}
function receivePayouts(state){
  const key='exchange-payout:'+prefix+':'+id
  const rows=(state.users[id]?.alerts||[]).filter(x=>x.dividend)
  if(rows.length){
    const stamp=x=>[x.t,x.code,x.dividend.number].join('/')
    const seen=localStorage.getItem(key)
    const end=rows.findIndex(x=>stamp(x)===seen)
    if(end!==0){
      payoutQueue.push(...rows.slice(0,end<0?rows.length:end).reverse())
      localStorage.setItem(key,stamp(rows[0]))
    }
  }
  showPayout()
}

$('#dialog').addEventListener('close',showPayout)
async function request(a=null,alertsOnly=false){
  const res=await exchangeFetch(prefix+(a?'/act':'/state'),a?{method:'POST',headers:{...sessionHeaders(),'Content-Type':'application/json'},body:JSON.stringify({id,a,key:crypto.randomUUID(),version})}:{headers:sessionHeaders()})
  const d=await res.json()
  if(!res.ok)throw Error(d.error||(res.status===403?'Вход на биржу недоступен. Проверьте статус аккаунта.':'Ошибка сервера'))
  if(localClub)id=d.s.viewer
  if(d.version<version)return false
  if(alertsOnly){receivePayouts(d.s);return false}
  const changed=version!==d.version
  if(changed&&s){
    flash={}
    for(const c of d.s.list){
      const old=s.list.find(x=>x.code===c.code)
      if(old&&unit(old)!==unit(c))flash[c.code]=unit(old)<unit(c)?'rise':'fall'
    }
    const last=d.s.users[id]?.alerts?.[0]
    if(!a&&last&&!last.dividend&&JSON.stringify(last)!==JSON.stringify(who()?.alerts?.[0]))notice(last.code+' · '+last.message)
  }
  s=d.s;version=d.version
  receivePayouts(s)
  bridge?.balance(Math.floor(who().cash/100))
  return changed
}
async function send(a,message,after){
  if(busy)return
  busy=true
  try {
    const old=Object.keys(who().badges).length
    await request(a)
    $('#dialog').close()
    if(after)after()
    render()
    const count=Object.keys(who().badges).length-old
    notice(message+(count>0?' · Новых наград: '+count:''))
  }catch(e){
    if($('#dialog').open)$('#dialog').close()
    await request().catch(()=>{})
    render();notice(e.message)
  }finally{busy=false}
}
function spark(c){
  const p=c.points.slice(-32).map(x=>x.price);if(p.length===1)p.push(p[0]);const a=Math.min(...p),b=Math.max(...p)
  return '<svg class="spark" viewBox="0 0 96 34" aria-hidden="true"><polyline stroke="'+(metrics(c,s.t).move>=0?'var(--green)':'var(--red)')+'" fill="none" stroke-width="2" points="'+p.map((v,i)=>[i*96/(p.length-1||1),31-27*(v-a)/(b-a||1)].join(',')).join(' ')+'"/></svg>'
}
function chart(c){
  const bars=candles(c.points,s.t,range)
  let point=0,last
  const line=bars.map((b,i)=>{
    const end=bars[i+1]?.at??Infinity
    while(point<c.points.length&&c.points[point].t<end){
      last=c.points[point++].base??last
    }
    return last??(i===bars.length-1?c.base:null)
  })
  const values=line.filter(v=>v!=null)
  const min=Math.min(...values,...bars.map(b=>b.lo)),max=Math.max(...values,...bars.map(b=>b.hi))
  const gap=Math.max(15,(max-min)*.09)
  const y=p=>239-217*(p-min+gap)/(max-min+2*gap)
  const w=610/bars.length,volume=Math.max(...bars.map(b=>b.volume),1)
  let svg=''
  for(let i=0;i<5;i++){
    const price=min-gap+(max-min+2*gap)*i/4
    if(Math.abs(y(unit(c))-y(price))<24)continue
    svg+='<path d="M0 '+y(price)+'H620" stroke="#293846" stroke-dasharray="3 4"/><text x="628" y="'+(y(price)+4)+'">'+funds(Math.round(price))+'</text>'
  }
  const personal=s.trades.filter(x=>x.code===c.code&&x.id===id&&x.t>=bars[0].at)
  bars.forEach((b,i)=>{
    const x=(i+.5)*w,bw=Math.min(13,w*.62)
    const col=b.close>=b.open?'#60dec0':'#ff8681'
    const hint=date(b.at)+' · открытие '+funds(b.open)+' · макс. '+funds(b.hi)+' · мин. '+funds(b.lo)+' · закрытие '+funds(b.close)+' · оборот '+lk(b.volume)+(line[i]!=null?' · прогноз '+lk(line[i]):'')
    svg+='<g fill="'+col+'" data-hint="'+hint+'"><path stroke="'+col+'" stroke-width="1.5" d="M'+x+' '+y(b.hi)+'V'+y(b.lo)+'"/><rect x="'+(x-bw/2)+'" y="'+y(Math.max(b.open,b.close))+'" width="'+bw+'" height="'+Math.max(1.7,Math.abs(y(b.close)-y(b.open)))+'"/><rect opacity=".5" x="'+(x-bw/2)+'" y="'+(287-36*b.volume/volume)+'" width="'+bw+'" height="'+36*b.volume/volume+'"/><rect fill="transparent" x="'+(i*w)+'" width="'+w+'" height="290"/></g>'
    const fills=personal.filter(tx=>tx.t>=b.at&&tx.t<(bars[i+1]?.at??Infinity))
    if(fills.length){
      const label=fills.map(tx=>(tx.side==='buy'?'Куплено ':'Продано ')+tx.n+' шт. · '+lk(tx.net)).join(' / ')
      svg+='<circle cx="'+x+'" cy="'+y(b.close)+'" r="5" stroke="#101720" fill="#ffd677" data-hint="'+label+'"/>'
    }
    if(i%Math.ceil(bars.length/5)===0)svg+='<text x="'+i*w+'" y="308">'+(range>=168?date(b.at).slice(0,5):date(b.at).slice(-5))+'</text>'
  })
  for(const o of s.orders.filter(o=>!o.status&&o.id===id&&o.code===c.code)){
    const py=Math.max(14,Math.min(239,y(o.price)))
    const label=({buy:'Покупка',sell:'Продажа',stop:'Стоп'})[o.side]
    svg+='<g pointer-events="none"><path d="M0 '+py+'H620" stroke="#90bfff" stroke-dasharray="6 4"/><text x="5" y="'+(py-3)+'" style="fill:#90bfff">'+label+' '+funds(o.price)+(py!==y(o.price)?' ↕':'')+'</text></g>'
  }
  const coords=line.map((v,i)=>v==null?'':((i+.5)*w)+','+y(v)).join(' ')
  svg+='<g pointer-events="none"><polyline stroke="#79b8ff" stroke-width="2.4" fill="none" points="'+coords+'"/><circle fill="#79b8ff" cx="'+(610-w/2)+'" cy="'+y(c.base)+'" r="4"/></g>'
  const pos=y(unit(c))
  return '<svg class="chart" role="img" aria-label="Свечной график '+c.code+'" viewBox="0 0 700 316">'+svg+
    '<g pointer-events="none"><path d="M0 '+pos+'H624" stroke="#f3c679" stroke-dasharray="4 4"/><rect x="621" width="79" height="24" rx="4" y="'+(pos-12)+'" fill="#f3c679"/><text x="630" y="'+(pos+5)+'" style="fill:#101720;font-weight:bold">'+funds(unit(c))+'</text></g></svg><small id="hint">Золотые точки — ваши сделки · наведите на свечу или точку</small>'
}
let minutes=duo||club?10080:1440,stake=50,solo=true
const factor=n=>'×'+(n/100).toFixed(2).replace('.',',')
const term=m=>m===30240?'До раунда · 21 дн.':m===10080?'До раунда · 7 дн.':m===1440?'До первого движения':m+' мин'
const member=d=>Object.values(d.players).includes(id)
const directionText=up=>up?'↑ Выше':'↓ Ниже'
function forecastPanel(c){
  const all=(s.forecasts||[]).filter(d=>d.code===c.code)
  const mine=all.find(member)
  const offers=all.filter(d=>!d.start&&!member(d))
  const header='<div class="bar"><h2>Куда пойдёт курс?</h2><b class="indexline">● '+lk(c.base)+'</b></div>'
  const previous=who().guesses?.find(x=>x.code===c.code)
  const recap=previous?row('Последний прогноз · '+previous.result,delta(previous.paid-previous.stake,sign(previous.paid-previous.stake)+' ЛК')):''
  const help=recap+note('Сравниваем синюю линию в начале и конце раунда. Покупка акций сама по себе её не двигает. При равенстве ставка возвращается.')
  const panel=body=>'<section class="prediction">'+header+body+help+'</section>'
  if(c.launch||c.rescue)return ''
  if(c.owner===id)return panel(row('Одиночные прогнозы',all.filter(d=>d.solo).length)+row('Дуэли',all.filter(d=>!d.solo&&d.start).length)+row('Ваш доход за всё время',lk(c.forecastFees||0))+note('Вы получаете 2,5% одиночной ставки или общего банка дуэли при результате без ничьей. Ставить на свою компанию нельзя.'))
  if(c.table||c.native)return panel(note('Прогнозы откроются после раунда.'))
  if(c.pool?.[id]?.balance)return panel(note('Для прогнозов сначала заберите остаток игрового капитала.'))
  if(linked(s,c,id))return panel(note('Директор этой компании связан с вашим портфелем через владение акциями. Выберите другую компанию.'))
  if(mine){
    const text=mine.start&&mine.minutes>=10080&&!mine.roundAt?'Ждём раунд владельца':mine.start?(mine.open==null?'Старт в '+local(mine.start).slice(-5):'Старт '+lk(mine.open)+' · осталось '+Math.ceil((mine.end-s.t)/60000)+' мин'):'Ожидание до '+date(mine.expires)
    return panel(row(directionText(mine.players.up===id)+' · '+term(mine.minutes),lk(mine.stake))+
      row(text,mine.start?(mine.minutes>=1440?'До '+date(mine.end):'Финиш '+local(mine.end).slice(-5)):btn('withdrawForecast','Отменить','text',mine.key))+
      (mine.start?'<progress max="'+mine.minutes+'" value="'+Math.max(0,minutesElapsed(mine))+'"></progress>':note('Приглашение видно другим участникам. Без соперника ставка вернётся.'))+
      row('Выплата · '+factor(mine.odds??(mine.solo?190:195)),lk(prize(mine.stake,mine.solo,mine.odds))))
  }
  const pills=(values,current,act,suffix)=>'<div class="toggle">'+values.map(x=>btn(act,x+suffix,current===x?'active':'',x)).join('')+'</div>'
  const toggle=duo?note('Игра против банка · соперник не требуется'):'<div class="toggle forecastMode">'+btn('mode','Без соперника',solo?'active':'','solo')+btn('mode','Дуэль · ×1,95',solo?'':'active','pair')+'</div>'
  const invites=offers.map(d=>row(s.users[Object.values(d.players)[0]].name+' · '+term(d.minutes)+' · '+lk(d.stake),btn('joinForecast','Принять · '+directionText(d.players.up==null),'outline',d.key))).join('')
  const offer=direction=>{
    const up=direction==='up'
    const {odds,limit}=solo?soloQuote(s,c,direction,id):{odds:195,limit:250}
    const payout=prize(stake*100,solo,odds)
    const disabled=stake>limit
    const text=disabled?'Лимит '+limit+' ЛК':'Выплата '+lk(payout)
    return '<button type="button" class="'+(up?'primary':'sell')+'" data-act="forecast" data-key="'+direction+'" '+(disabled?'disabled':'')+'>'+
      directionText(up)+' · '+factor(odds)+'<small>'+text+'</small></button>'
  }
  const timing=minutes>=10080?roundText(minutes,solo):solo?(minutes===1440?'Первое изменение на пятиминутной отметке, максимум за сутки.':'Сравним курс сейчас и через '+term(minutes)+'.'):'Ждём встречную ставку '+(club?'до суток':'15 минут')+'. Старт на следующем шаге после подбора.'
  const blocked=solo&&atBound(c)?'Базовый курс на пределе. Дождитесь движения.':''
  return panel((solo&&soloQuote(s,c,'up',id).restricted?note('Серия точных прогнозов · лимит 10 ЛК до '+local(who().risk[c.owner].until)):'')+toggle+(solo&&!club?'':invites)+
    '<div class="actions">'+[...(solo?[1440]:[]),...(duo||club?[10080]:[]),...(club?[30240]:[])].map(m=>btn('horizon',term(m),minutes===m?'primary':'outline',m)).join('')+'</div>'+
    '<div class="forecastGrid">'+pills(horizons,minutes,'horizon',' мин')+pills(club&&solo?stakes.filter(x=>x<=100):stakes,stake,'stake',' ЛК')+'</div>'+
    note(timing+' При ошибке теряете '+stake+' ЛК.')+
    (club&&solo&&soloQuote(s,c,'up',id).budget<2500?note('Запас банка ограничен. Попробуйте меньшую ставку или дуэль.'):'')+
    (blocked?note(blocked):'<div class="forecastGrid choices">'+offer('up')+offer('down')+'</div>')+
    (solo?'<details><summary>Лимиты и коэффициенты</summary>'+note('Предел чистого выигрыша по одному владельцу за 30 дней — 1 500 ЛК. После пяти побед подряд за неделю лимит ставки снижается до 10 ЛК на неделю. При 10 победах из последних 12 за месяц — на 30 дней. Коэффициент фиксируется при приёме. Выплата включает ставку. Учитываем серию, историю результатов, курс и ставки на ту же сторону.')+'</details>':''))

}
const minutesElapsed=d=>(s.t-d.start)/60000
function forecastHistory(u){
  const pending=(s.forecasts||[]).filter(member)
  return block('Прогнозы на курс',grid(label('Итог',sign(u.forecastNet||0)+' ЛК'),label('Угадано',(u.correct||0)+' из '+(u.attempts||0)),label('В ставках',lk(pending.reduce((v,d)=>v+d.stake,0))),label('Активно',pending.length+' / 3'))+
    pending.map(d=>row('<a href="#market/'+d.code+'">'+d.code+' · '+directionText(d.players.up===id)+'</a>',lk(d.stake),d.start?'До '+date(d.end):'Ищем пару')).join('')+
    (u.guesses||[]).slice(0,12).map(x=>row(x.code+' · '+directionText(x.up)+' · '+term(x.minutes)+' · '+factor(x.odds??(x.solo?190:195))+'<small>'+date(x.t)+'</small>',x.result+(x.open!=null?'<small>'+funds(x.open)+' → '+funds(x.final)+'</small>':''),delta(x.paid-x.stake,sign(x.paid-x.stake)+' ЛК'))).join('')+
    note('Результат ставок учитывается отдельно от портфеля акций.'))
}

function fold(title,content,hint=''){
  return content?'<details class="fold"><summary>'+title+(hint?'<small>'+hint+'</small>':'')+'</summary>'+content+'</details>':''
}
function riskFor(c,m){
  const spread=(m.high-m.low)/Math.max(1,m.open)
  if(c.rescue||c.cash<c.capital*.15)return ['high','Высокий','В резерве меньше 15% начального капитала.']
  if(spread>=.30)return ['high','Высокий','Размах цены за сутки достиг 30% от начальной цены дня.']
  if(s.t-c.opened<day||c.points.length<3)return ['new','Мало данных','Для оценки нужны сутки торгов и хотя бы три отметки цены.']
  if(m.whale)return ['mid','Средний','Один участник держит больше 30% акций. Крупная продажа может снизить цену.']
  if(spread>=.10||c.cash<c.capital*.5)return ['mid','Средний',spread>=.10?'Размах цены за сутки достиг 10%.':'Резерв меньше половины начального капитала.']
  return ['low','Низкий','Размах цены за сутки меньше 10%, в резерве не менее половины начального капитала.']
}
function changeNote(c){
  const p=c.points.findLast(x=>x.prev&&x.price!==x.prev)
  if(!p)return 'Цена ещё не менялась'
  const why=p.reason.replace('Игры за 5 мин','Результат игр за 5 минут').replace('Первичное размещение','Начало торгов')
  return date(p.t)+' · '+esc(why)+' · курс '+delta(p.price/p.prev-1)
}
function holdings(c){
  const p=c.pool?.[id],cost=c.book[id]?.cost||0,shares=qty(c,id)
  if(!shares&&!p?.deposited)return ''
  const worth=positionValue(c,id),net=worth-cost,available=p?.balance||0
  const poolNet=p?(p.paid||0)+(p.rebate||0)-p.loss:0
  const locked=c.native||c.table
  return '<div class="myMoney">'+
    (shares?row('Ваши акции · '+shares+' шт.',lk(cost))+row('После продажи',lk(worth),delta(net,sign(net)+' ЛК')):'')+
    (p?.deposited?row('Внесено во вклады',lk(p.deposited))+row('Итог вкладов',delta(poolNet,sign(poolNet)+' ЛК'))+
      (available?row(locked?'Доступно после раунда':'Можно забрать',lk(available)):row('Возвращено',lk(p.returned||0))):'')+'</div>'
}
function riskText(c,m){
  const [tone,label,message]=riskFor(c,m)
  return '<details class="risk '+tone+'"><summary>Риск акции · '+label+'</summary>'+note(message+' Оценка по прошлым данным. В игре на вклады можно потерять всю незащищённую сумму.')+'</details>'
}
function companyCard(c){
  const m=metrics(c,s.t),owner=s.users[c.owner],mine=c.owner===id
  const free=Math.max(0,tier(c).float-sold(c))
  const status=c.launch?'Заявки до '+date(c.launch):c.rescue?'Покупки на паузе':free?'В продаже · '+free+' шт.':'Раскуплено'
  const p=c.pool?.[id],waiting=(s.forecasts||[]).some(d=>d.code===c.code&&member(d))
  const blocked=linked(s,c,id),canInvest=!c.launch&&!c.rescue&&!c.native&&!c.table&&!blocked&&!waiting
  const canPredict=!c.launch&&!c.rescue&&!blocked&&!p?.balance&&!c.native&&!c.table
  const tradeLabel=c.launch?'Оставить заявку':qty(c,id)?'Мои акции':c.rescue||sold(c)>=tier(c).float?'Подробнее':'Купить акции'
  return '<section class="listingCard"><a class="coTitle" href="#market/'+c.code+'"><span data-owner="'+c.code+'"></span>'+
    '<span><b>'+esc(c.name)+'</b><small>'+c.code+' · '+esc(owner.name)+(mine?' · Вы':'')+'</small></span>'+live(c)+'<span aria-hidden="true">›</span></a>'+
    '<a class="stockLine" href="#market/'+c.code+'"><strong>'+lk(unit(c))+' за шт.</strong><span>'+status+'</span></a>'+
    '<div class="stockCount">У вас · '+qty(c,id)+' шт.</div>'+
    holdings(c)+
    '<details class="stockMore"><summary>Риски и динамика</summary>'+riskText(c,m)+'<div class="lastMove">'+changeNote(c)+'</div></details>'+
    '<div class="cardActions">'+(mine?'<a class="primary" href="#company">Управлять</a><a href="#market/'+c.code+'">График</a>':
    btn('openTrade',tradeLabel,'primary',c.code)+
    (p?.balance?btn('openFunds','Мой вклад','outline',c.code):canInvest?btn('openFunds','Вложить ЛК','outline',c.code):'')+
    (canPredict||waiting?btn('openForecast',waiting?'Мой прогноз':'Прогноз','outline',c.code):''))+'</div></section>'
}
function introText(){
  return '<ol class="firstSteps"><li><b>Купить акции</b>Продайте дороже или получайте дивиденды. Цена может упасть.</li>'+
    '<li><b>Вложить ЛК</b>Владелец играет на ваш вклад. Вы получаете 90% новой прибыли своей доли и рискуете незащищённой частью.</li>'+
    '<li><b>Сделать прогноз</b>Угадайте, вырастет курс или упадёт. Если ошибётесь, потеряете ставку.</li></ol>'
}
function overview(all){
  const mine=owned(s,id),intro=localStorage.getItem('marketIntro13/'+id)!=='done'
  const empty='<div class="emptyMarket"><h2>Пока нет компаний</h2>'+note('Можно открыть свою компанию или дождаться первого выпуска акций.')+
    '<a href="#company" class="primary">Открыть компанию от '+capitalPrice(tiers[0].capital)+'</a></div>'
  return '<div class="bar"><h1>Рынок акций</h1>'+btn('guide','Как начать','text')+'</div>'+
    (mine?.native?'<a class="launch" href="#casino">Продолжить игру на вклады →</a>':'')+
    (all.length?'<div class="companyCards">'+all.map(companyCard).join('')+'</div>':empty)+
    (intro?'<details class="welcome"><summary>Как устроена биржа</summary>'+introText()+btn('gotIntro','Понятно','text')+'</details>':'')+
    '<a class="backMarket" href="#feed">Лента событий →</a>'
}
function market(){
  const all=active(),c=company()
  if(bridge&&(!c||currentHash()!=='#market/'+c.code))return overview(all)
  if(!c)return block('Торги ещё не начались','<a href="#company">Выпустить акции →</a>')
  selected=c.code
  const m=metrics(c,s.t),rep=reputation(c,s.t)
  const top=all.map(x=>{
    const f=metrics(x,s.t)
    return '<a class="stock '+(x===c?'current':'')+'" href="#market/'+x.code+'">'+identity(x)+spark(x)+'<span><b>'+funds(unit(x))+'</b><small>'+delta(f.move)+'</small></span></a>'
  }).join('')
  const ranges=[[1,'1ч'],[6,'6ч'],[24,'1д'],[168,'7д'],[720,'30д']].map(([k,t])=>btn('range',t,range===k?'active':'',k)).join('')
  const pointList=c.points.slice(showAll?0:-6).reverse().map(p=>row('<small>'+date(p.t)+'</small>'+esc(p.reason),funds(p.price)+' '+delta(p.price/p.prev-1))).join('')
  const watch=btn('follow',who().follow?.includes(c.code)?'★ В подписках':'☆ Подписаться','text',c.code)
  const info=block('Владелец и акционеры','<div class="brandcard l'+c.level+'" style="--brand:'+c.color+'">'+logo(c)+'<div><b>'+tier(c).name+' «'+esc(c.name)+'»</b>'+note(esc(c.motto))+'</div></div>'+
    row('Директор',s.users[c.owner].name)+
    (c.about?note(esc(c.about)):'')+
    (c.post?'<blockquote>'+esc(c.post.text)+'<small>Обращение · '+date(c.post.t)+'</small></blockquote>':'')+
    row('Стабильность · '+rep.score+'/100','Прибыльных дней '+rep.week.wins+'/7 · '+rep.month.wins+'/30')+
    grid(label('Резерв',lk(c.cash)),label('Капитализация',lk(unit(c)*tier(c).float)),label('Акционеров',m.holders),label('Свободно',tier(c).float-sold(c)+' из '+tier(c).float))+
    (club?row('<a href="#portfolio">К полуночи · '+c.code+'</a>',lk(clubPreview(s).find(x=>x.id===id&&x.code===c.code)?.amount||0)):'')+
    '<details><summary>Показатели компании</summary>'+
    row('Личные игры сегодня',sign(c.daily*100)+' ЛК')+row('Серия интервалов',c.streak)+
    row('За час',delta(m.hour))+row('От максимума',delta(unit(c)/c.peak-1))+
    row('Базовый курс',lk(c.base))+row('Предел с учётом резерва',lk(c.limit))+
    row('Дней прибыли подряд',c.stable)+row('Фонд дивидендов',lk(c.div))+
    row('Спрос по заявкам, шт.',s.orders.filter(o=>!o.status&&o.code===c.code&&o.side==='buy').reduce((n,o)=>n+o.n,0))+'</details>'+
    '<h3>Крупнейшие акционеры</h3>'+ (s.users.filter(u=>qty(c,u.id)).sort((a,b)=>qty(c,b.id)-qty(c,a.id)).slice(0,5).map(u=>row(u.name,u.private&&u.id!==id?'Сумма скрыта':qty(c,u.id)+' шт. · '+Math.round(qty(c,u.id)/tier(c).float*100)+'%')).join('')||note('Пока нет акционеров')))
  const center='<section class="plot '+(enlarged?'expanded ':'')+(justOpened===c.code?' debut':'')+'"><div class="bar">'+identity(c)+'<span class="pill">'+(c.rescue?'Не хватает резерва':c.launch?'До открытия':'Торги открыты')+'</span></div>'+
    '<div class="bar"><div class="price '+(flash[c.code]||'')+'">'+lk(unit(c))+' '+delta(m.move)+'</div><div class="toggle">'+ranges+btn('enlarge',enlarged?'Свернуть':'⛶','text')+'</div></div>'+
    '<div class="bar activity"><span>'+(playing(c,s.t)?'Владелец сейчас играет':'Нет недавних раундов')+'</span>'+(c.owner===id?btn('session',playing(c,s.t)?'Завершить игру':'Начать игру','outline'):watch)+'</div>'+
    chart(c)+'<details><summary>Показатели и настройки графика</summary><div class="actions">'+btn('watch','Сигналы','outline')+btn('compare','Сравнение','outline')+btn('theme','Цвет графика','outline')+'</div>'+note(changeNote(c))+grid(label('Мин. 24ч',funds(m.low)),label('Макс. 24ч',funds(m.high)),label('Оборот 24ч',lk(m.volume)),label('Спрос',Math.round(sold(c)/tier(c).float*100)+'%'))+'</details></section>'
  if(bridge){
    const pool=c.pool?.[id]?.balance
    const history=block('Движение цены',pointList,btn('more',showAll?'Свернуть':'Все события','text'))
    return '<a class="backMarket" href="#market">← Все компании</a>'+
      '<div class="dealLayout"><div>'+center+'</div><div class="ticket">'+ticket(c)+'</div></div>'+
      fold('Вклады',poolPanel(c),pool?'Ваш вклад · '+lk(pool):'Владелец играет на вложенные ЛК. Возможны убытки.')+
      fold('Прогноз на курс',forecastPanel(c),'Выберите направление движения цены')+
      fold('О компании',info,'Владелец, резерв и акционеры')+
      fold('История цены',history)
  }
  return '<div class="headings"><h1>Рынок</h1><span>Индекс ЛУЗ <b>'+Math.round(all.reduce((a,x)=>a+unit(x),0)/all.length)+'</b></span><span>Оборот за сутки <b>'+lk(all.reduce((a,x)=>a+metrics(x,s.t).volume,0))+'</b></span><small>'+local(s.t)+' · Кипр</small></div>'+
    '<div class="heat">'+all.map(x=>{
      const v=metrics(x,s.t).move
      return '<a href="#market/'+x.code+'" style="--tone:'+(v<0?'248,104,101':'50,209,161')+';--intensity:'+Math.min(.5,.08+Math.abs(v)*.65)+'">'+(who().follow?.includes(x.code)?'★ ':'')+x.code+' '+delta(v)+'</a>'
    }).join('')+'</div>'+
    '<div class="market"><div class="watch">'+block('Компании',top,'<small>Цена / 24ч</small>')+
    '<a class="launch" href="#company">'+(owned(s,id)?'Моя компания':'＋ Выпустить акции')+'</a></div>'+
    '<div class="center">'+center+poolPanel(c)+forecastPanel(c)+'</div><div class="ticket">'+ticket(c)+'</div><div class="history">'+block('Движение цены',pointList,btn('more',showAll?'Свернуть':'Все события','text'))+'</div>'+
    '<div class="issuer">'+info+'</div><div class="feed">'+block('В эфире',headlines(5),'<a href="#feed">ТВ ↗</a>')+'</div></div>'
}
function ticket(c){
  const launch=c.launch?note('Торги начнутся '+local(c.launch)+'. Можно заранее указать цену покупки. Очередь по времени подачи, без заморозки ЛК.'):''
  if(c.owner===id)return block('Ваша компания',launch+note('Собственными акциями торговать нельзя.')+'<a href="#company">Управлять →</a>')
  const support=c.rescue&&qty(c,id)?block('Помощь компании',note('До восстановления нужно '+lk(c.capital/10-c.cash)+'. Взнос вернётся при закрытии, если хватит резерва после выкупа акций.')+
    '<input aria-label="Взнос" id="support" type="number" min="1" value="'+Math.ceil((c.capital/10-c.cash)/100)+'">'+btn('support','Помочь','outline')):''
  const tender=c.tender?block('Выкуп без комиссии',note('До '+date(c.tender.until)+' · осталось '+c.tender.n+' шт. Для акций, купленных до объявления и удержанных от 30 минут. Цена ограничена курсом объявления.')+
    (matured(s,c.book[id])?btn('accept','Продать 1 за '+lk(tenderPrice(c)),'outline',tenderPrice(c)):'')):''
  return tender+support+block(c.launch?'Подписка на выпуск':'Заявка на сделку',launch+'<div class="toggle wide">'+btn('side','Купить',side==='buy'?'active':'','buy')+btn('side','Продать',side==='sell'?'active':'','sell')+'</div>'+
    '<details class="advanced" '+(c.launch?'open':'')+'><summary>Расширенные настройки</summary><label>Когда исполнить<select id="kind">'+(c.launch?'':'<option value="market">Сейчас</option>')+'<option value="limit">'+(side==='buy'?'По цене или дешевле':'По цене или дороже')+'</option>'+(side==='sell'?'<option value="stop">Стоп при падении</option>':'')+'</select></label>'+
    '<label id="threshold" hidden>Цена за акцию, ЛК<input id="limit" type="number" step=".01" min=".01" value="'+unit(c)/100+'"></label></details>'+
    '<label>Количество акций<div class="counter">'+btn('minus','−')+'<input aria-label="Количество акций" id="qty" type="number" min="1" value="'+n+'">'+btn('plus','+')+'</div></label>'+
    '<div id="preview"></div>'+note('В портфеле · '+qty(c,id)+' шт. · <a href="#orders">Мои заявки →</a>'))
}
function preview(){
  const box=$('#preview')
  if(!box)return
  const c=company(),kind=$('#kind').value
  $('#threshold').hidden=kind==='market'
  const advanced=$('#kind').closest('details')
  advanced.querySelector('summary').textContent=kind==='market'?'Расширенные настройки':kind==='stop'?'Автопродажа при падении':'Заявка по заданной цене'
  n=Number($('#qty').value)
  if(kind!=='market'){
    box.innerHTML=note('Срок 7 суток. Средства и акции не резервируются. Исполнение целиком, при наличии ресурсов. '+(kind==='stop'?'Цена продажи может оказаться ниже порога.':'Лимит учитывается до комиссии 3% и доли новой прибыли при продаже.'))+btn('place','Оставить заявку','primary')
    return
  }
  try{
    if(side==='sell'&&n>qty(c,id))throw Error('Не хватает акций')
    if(c.rescue&&side==='buy')throw Error('Покупки приостановлены')
    const q=quote(c,side,n,id)
    if(side==='buy'&&q.net>who().cash)throw Error('Не хватает ЛК')
    box.innerHTML=row('Средняя цена',lk(Math.round(q.gross/n)))+row('Комиссия 3%',lk(q.fee))+
      (side==='sell'?row('Доля новой прибыли · '+profitRate+'%',lk(q.participation))+row('Итог продажи',delta(q.net-q.basis,sign(q.net-q.basis)+' ЛК')):'')+
      row(side==='buy'?'К оплате':'К получению','<strong>'+lk(q.net)+'</strong>')+
      (side==='buy'&&qty(c,id)+n>=tier(c).float*.3?note('Крупный пакет · '+Math.round((qty(c,id)+n)*100/tier(c).float)+'% выпуска. Продажа всего пакета снизит цену. Серия крупных выходов может привести к санации.'):'')+
      (side==='buy'?projection(c,q):'')+
      btn('trade',(side==='buy'?'Купить за ':'Продать за ')+lk(q.net),side==='buy'?'primary':'sell',q.net)+
      note('Каждая следующая акция в сделке меняет цену. Итог уже учитывает это.')
  }catch(e){box.innerHTML=note(esc(e.message))}
}
function headlines(count){
  return s.news.slice(0,count).map(x=>'<article><small>'+date(x.t)+' · '+x.category+'</small><b>'+(x.code||'ЛУЗ')+'</b> '+esc(x.text)+'</article>').join('')||note('Событий пока нет')
}
function social(){
  const popular=active().map(c=>({c,count:c.followers??s.users.filter(u=>u.follow?.includes(c.code)).length,holders:metrics(c,s.t).holders}))
    .sort((a,b)=>b.count-a.count||b.holders-a.holders)
  const waiting=(s.forecasts||[]).filter(d=>!d.start&&!member(d))
  const invites=waiting.length?block('Ждут соперника',waiting.map(d=>row('<a href="#market/'+d.code+'">'+d.code+' · '+directionText(d.players.up==null)+'</a>',lk(d.stake)+' · '+d.minutes+' мин','До '+date(d.expires))).join('')):''
  return invites+'<div class="pair">'+block('Подписки и акционеры',popular.map(({c,count,holders})=>
    row('<a href="#market/'+c.code+'">'+identity(c)+'</a>',count+' ★ · '+holders+' держ.',btn('follow',who().follow?.includes(c.code)?'Отписаться':'Подписаться','text',c.code))).join('')||note('Ждём первых компаний.'))+
    block('Прибыльные дни',popular.sort((a,b)=>reputation(b.c,s.t).score-reputation(a.c,s.t).score).map(({c})=>{
      const rep=reputation(c,s.t)
      return row(c.code,rep.score+'/100',rep.month.wins+' прибыльных дней из '+rep.month.days)
    }).join('')+note('Оценка учитывает долю прибыльных дней за неделю и месяц. У новой компании 50 баллов.'))+'</div>'+
    block('Портфели участников',s.users.map(u=>{
      const hidden=u.private&&u.id!==id
      const positions=active().filter(c=>qty(c,u.id)).map(c=>'<a href="#market/'+c.code+'">'+c.code+(hidden?'':' ×'+qty(c,u.id))+'</a>')
      return row(u.name,positions.join(' · ')||'Нет акций',hidden?'Суммы скрыты':lk(portfolioStats(s,u.id).value))
    }).join(''),btn('privacy',who().private?'Показать суммы':'Скрыть суммы','outline'))+
    note('Настройка скрывает суммы на витрине участников. Суммы сделок на бирже публичны.')
}
function performance(u){
  const stats=portfolioStats(s,id),history=u.history||[]
  const data=[...history,{t:s.t,...stats}]
  const midnight=history.find(x=>local(x.t).slice(0,10)===local(s.t).slice(0,10))
  const change=t=>t?delta(stats.pnl-t.pnl,sign(stats.pnl-t.pnl)+' ЛК'):'—'
  const exits=s.trades.filter(x=>x.id===id&&x.side!=='buy').sort((a,b)=>b.profit-a.profit)
  const deal=x=>x?x.code+' · '+sign(x.profit)+' ЛК':'—'
  const prices=data.map(x=>x.value),lo=Math.min(...prices),hi=Math.max(...prices)
  const path=prices.map((v,i)=>(i?'L':'M')+(i*760/Math.max(1,prices.length-1))+','+(118-110*(v-lo)/Math.max(1,hi-lo))).join(' ')
  return block('Стоимость акций · до 31 дня',
    '<svg class="equity" viewBox="0 0 760 125" preserveAspectRatio="none" role="img" aria-label="Стоимость акций по часам"><defs><linearGradient id="wash" x2="0" y2="1"><stop stop-color="#65dfbd" stop-opacity=".35"/><stop offset="1" stop-color="#65dfbd" stop-opacity="0"/></linearGradient></defs><path d="'+path+' L760,125 L0,125Z" fill="url(#wash)"/><path d="'+path+'" stroke="#65dfbd" stroke-width="2" fill="none"/></svg>'+
    row(date(data[0].t),'Пик '+lk(hi),date(s.t))+
    grid(label('Итого с дивидендами',delta(stats.pnl,sign(stats.pnl)+' ЛК')),label('К сумме покупок',delta(stats.roi)),label('С полуночи',change(midnight)),label('За 7 дней',change(history.findLast(x=>x.t<=s.t-7*day))))+
    row('Лучший выход',deal(exits.at(-1)))+row('Худший выход',deal(exits[0]))+note('Результат включает комиссии и дивиденды. История сохраняется каждый час.'))
}
let poolGame='coin'
const faceName=v=>v==='heads'?'Орёл':v==='tails'?'Решка':esc(v)
const choices=(title,list)=>'<label>'+title+'<select id="poolPick">'+list.map(([v,t])=>'<option value="'+v+'">'+t+'</option>').join('')+'</select></label>'
const numberField=(title,min,max,value,step=1)=>'<label>'+title+'<input id="poolParam" type="number" required min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'"></label>'
function poolOptions(){
  let fields=''
  switch(poolGame){
    case 'coin':return '<div class="actions">'+btn('flip','Орёл','primary','heads')+btn('flip','Решка','outline','tails')+'</div>'
    case 'roulette':fields=choices('Ставка',[['red','Красное ×2'],['black','Чёрное ×2'],['even','Чётное ×2'],['odd','Нечётное ×2'],['low','1–18 ×2'],['high','19–36 ×2'],...Array.from({length:37},(_,i)=>[i,'Число '+i+' ×36'])]);break
    case 'dice':fields=numberField('Шанс, %',2,95,50)+choices('Диапазон',[['under','Нижний'],['over','Верхний']])+note('Множитель равен 97 / шанс в процентах.');break
    case 'crash':fields=numberField('Автовывод при ×',1.01,10000,2,.01)+note('Успех, если точка краха не ниже цели.');break
    case 'plinko':fields=choices('Риск',[['low','Низкий · до ×10'],['medium','Средний · до ×33'],['high','Высокий · до ×170']])+note('12 рядов. Итог зависит от лунки.');break
    case 'horse':fields=choices('Победитель',odds.map((x,i)=>[i+1,'№ '+(i+1)+' · ×'+x/100]));break
    case 'mines':fields=numberField('Мин на 25 клеток',1,24,3);break
    case 'higher_lower':fields=note('Угадайте направление следующей карты. Равные пропускаем. До 20 ходов.');break
    case 'blackjack':fields=note('Шесть колод. Дилер останавливается на 17. Блэкджек платит 3 к 2. Без удвоения и разделения.');break
  }
  return fields+btn('flip','Играть','primary')
}
root.addEventListener('change',e=>{
  if(e.target.id!=='poolGame')return
  poolGame=e.target.value
  $('#poolOptions').innerHTML=poolOptions()
})
function roundControls(t,owner){
  const status=row(games[t.game]+' · '+lk(t.stake),'До '+local(t.until).slice(-5))
  if(!owner)return status+note('Вклад можно забрать сразу после завершения раунда.')
  const action=(key,title)=>btn('poolMove',title,'outline',key)
  let panel=''
  if(t.game==='blackjack'){
    panel=row('Дилер · '+rank(t.dealer[0]),t.hand.map(rank).join(' · ')+' = '+points(t.hand))+
      action('hit','Ещё карту')+action('stand','Хватит')
  }else if(t.game==='mines'){
    panel='<div class="poolBoard">'+Array.from({length:25},(_,i)=>t.safe.includes(i)?'<span>✓</span>':action(i,i+1)).join('')+'</div>'
  }else{
    const {up,down}=hiCounts(t)
    panel=row('Текущая карта',rank(t.card))+(up?action('up','Выше · '+up):'')+(down?action('down','Ниже · '+down):'')
  }
  return status+panel+(t.offer!=null?action('cash','Забрать '+lk(t.offer)):'')+note('По таймеру дилер завершит раздачу, а в других играх сработает автовывод. Если ходов ещё нет, сервер сделает один ход.')
}
function poolResult(code){
  const c=s.list.find(x=>x.code===code)
  if(c.table)return
  const r=c.poolLog[0]
  modal('Выпало · '+faceName(r.face),row(games[r.game],lk(r.stake))+row('Результат',sign(r.net)+' ЛК')+row('Восстановлено',lk(r.restored))+row('Директору',lk(r.fee))+row('Прибыль инвесторов',lk(Math.max(0,r.net-r.restored-r.fee)))+row('Возврат из фонда',lk(r.rebate||0)))
}
function poolPanel(c){
  if(c.launch)return ''
  const total=c.available??playCapital(c),p=c.pool?.[id],owner=c.owner===id,last=c.poolLog?.[0]
  const personal=owner?row('Ваш доход за управление',lk(c.managerPaid||0)):
    (p?row('Ваш остаток',lk(p.balance))+row('Защищено от ставок',lk(p.floor||0))+row('Получено прибыли',lk(p.paid))+row('Возвраты из фонда',lk(p.rebate||0))+row('Потери до восстановления',lk(p.loss)):'')
  const actions=localClub&&owner?nativeControls(c):c.native?note('Идёт игра · '+titles[c.native]+'. Возврат остатка доступен после раунда.'):c.table?roundControls(c.table,owner):owner?(total&&!c.rescue?
    '<label>Игра<select id="poolGame">'+Object.entries(games).map(([v,n])=>'<option value="'+v+'" '+(v===poolGame?'selected':'')+'>'+n+'</option>').join('')+'</select></label>'+
    '<label>Ставка из общего капитала, ЛК<input type="number" step="0.01" min="0.01" max="'+Math.min(total/100,100000)+'" id="poolStake" value="'+Math.min(total/100,100)+'"></label><div id="poolOptions">'+poolOptions()+'</div>':
    note(c.rescue?'Игра приостановлена до пополнения резерва.':'Ждём вкладов. Другой игрок может вложиться на странице компании.')):
    ((!c.rescue&&!linked(s,c,id)?btn('invest','Вложить ЛК','primary'):'')+(p?.balance?btn('exitPool','Забрать '+lk(p.balance),'outline')+(localClub?btn('policy','Мои ограничения','outline'):''):''))
  return block('Игровой капитал · '+c.code,
    grid(label('Доступно для игры',lk(total)),label('Результат раундов',sign(c.poolNet||0)+' ЛК'))+personal+
    note('Владелец выбирает игру и ставку. Можно потерять всю незащищённую часть. Покупка акций не пополняет этот счёт.')+
    (!protectionLeft(s)?note('Фонд возвратов исчерпан. Дальнейшие потери не компенсируются.'):'')+
    (localClub?row('Игры управляющего · '+(c.roundCount||0),'Результат к обороту · '+(c.turnover?pct((c.poolNet-c.managerPaid)/c.turnover):'—')):'')+
    '<div class="poolControls">'+actions+'</div>'+
    (last?row('Выпало · '+faceName(last.face),delta(last.net,sign(last.net)+' ЛК')):'')+
    '<details><summary>Как делятся деньги и история игр</summary>'+
    note('Ставка и результат делятся пропорционально незащищённым остаткам. Сначала восстанавливаются потери каждого инвестора в этой компании, даже после выхода. Из новой прибыли 10% получает директор, 90% — инвестор. Начисление сразу в кошелёк. Дневной фонд не участвует.')+
    note('Отдельный фонд возвращает в кошелёк 25% потери за раунд, до 50 ЛК в день на инвестора по всем компаниям. Остаток фонда '+lk(protectionLeft(s))+'. После исчерпания возвраты прекращаются.')+
    (c.poolLog||[]).map(r=>row(date(r.t)+' · '+(titles[r.game]||games[r.game||'coin'])+' · '+faceName(r.face),sign(r.net)+' ЛК',lk(r.fee)+' директору')).join('')+'</details>')
}
function poolHistory(){
  const rows=s.list.filter(c=>c.pool?.[id]||c.owner===id&&c.poolLog?.length)
  return rows.length?block('Игровой капитал',rows.map(c=>{
    const p=c.pool?.[id],net=p?p.paid+(p.rebate||0)-p.loss:c.managerPaid
    if(p)return block(c.code,holdings(c)+(p.balance&&!c.closed?'<a href="#market/'+c.code+'">Управлять вкладом →</a>':''))
    return row(c.closed?c.code+' · закрыта':'<a href="#market/'+c.code+'">'+c.code+'</a>',p?'Остаток '+lk(p.balance):'Управление',delta(net,sign(net)+' ЛК'))
  }).join('')+note('Итог включает возвраты и полученную прибыль за вычетом невосстановленных потерь. Учёт акций ведётся отдельно.')):''
}
function portfolio(){
  const u=who(),held=active().filter(c=>qty(c,id)),value=held.reduce((n,c)=>n+positionValue(c,id),0)
  const cost=held.reduce((n,c)=>n+c.book[id].cost,0)
  const pending=s.orders.filter(o=>o.id===id&&!o.status).length
  return '<div class="bar"><h1>Портфель</h1><a href="#orders">Заявки и сделки'+(pending?' · '+pending:'')+' →</a></div>'+
    grid(label('Вложено в акции',lk(cost)),label('При продаже сейчас',lk(value)),label('Разница после комиссий',delta(value-cost,sign(value-cost)+' ЛК')),label('Дивиденды получены',lk(u.div)))+
    (u.profits?row('Итог прошлых продаж',sign(u.profits)+' ЛК'):'')+
    block('Мои акции',held.map(c=>row('<a href="#market/'+c.code+'">'+identity(c)+'</a>',qty(c,id)+' шт. · '+lk(positionValue(c,id)),delta(positionValue(c,id)/c.book[id].cost-1))).join('')||note('Пока нет акций. <a href="#market">Открыть рынок →</a>'))+
    poolHistory()+
    fold('Выплаты за день',rewards())+
    fold('Мои прогнозы',forecastHistory(u))+
    fold('Уведомления',block('Уведомления',(u.alerts||[]).slice(0,12).map(x=>row('<small>'+date(x.t)+'</small><a href="#market/'+x.code+'">'+x.code+' ↗</a>',esc(x.message))).join('')||note('Здесь появятся исполнения заявок, дивиденды и скачки курса от 25%.')))+
    fold('Результаты и история продаж',performance(u)+block('После продажи',note('Оценка на пике учитывает 3% комиссии без доли новой прибыли. Реальная цена пакета зависит от спроса.')+(s.trades.filter(x=>x.id===id&&x.side==='sell').slice(-10).reverse().map(x=>{
      const c=s.list.find(c=>c.code===x.code)
      const points=x.point==null?c.points.filter(p=>p.t>=x.t):c.points.slice(x.point)
      const peak=points.reduce((a,p)=>Math.max(a,p.price),0)
      const missed=Math.floor(peak*x.n*.97)-x.net
      return row(x.code+' · '+date(x.t), 'Прибыль '+sign(x.profit)+' ЛК','Пик '+lk(peak)+' · разница по курсу '+sign(missed)+' ЛК')
    }).join('')||note('Здесь будет виден максимум курса после выхода.'))))+
    fold('Выписка по счёту',block('Выписка по счёту',s.ledger.filter(x=>x.id===id).slice(-80).reverse().map(x=>row('<small>'+date(x.t)+' · '+(x.code||'ЛУЗ')+'</small>'+esc(x.reason),delta(x.delta,sign(x.delta)+' ЛК'),lk(x.balance))).join('')||note('Здесь появятся сделки и выплаты.')))
}
function orders(){
  return '<h1>Мои заявки</h1>'+block('Отложенные сделки',s.orders.filter(o=>o.id===id).reverse().map(o=>
    row('<a href="#market/'+o.code+'">'+o.code+'</a> · '+({buy:'Купить ≤',sell:'Продать ≥',stop:'Стоп ≤'}[o.side])+' '+lk(o.price)+' · '+o.n+' шт.<small>До '+date(o.expires)+'</small>',o.status||esc(o.wait)||'Ожидает',
      o.status?(o.total?lk(o.total):''):btn('cancel','Отменить','outline',o.key))).join('')||note('В форме сделки выберите исполнение по заданной цене.'))+
    block('Исполненные сделки',s.trades.filter(x=>x.id===id).slice(-50).reverse().map(x=>row('<small>'+date(x.t)+(x.orderId?' · автоматически':'')+'</small>'+x.code+' · '+(x.side==='buy'?'Куплено':x.side==='close'?'Выкуплено':'Продано')+' '+x.n+' шт.',lk(x.net),x.profit?delta(x.profit,sign(x.profit)+' ЛК'):'')).join('')||note('Сделок пока нет.'))
}
const capitalPrice=whole=>lk(whole*100)
function tierTable(){
  return '<div class="tiers">'+tiers.map((t,i)=>'<label class="level"><input type="radio" name="level" value="'+i+'" '+(i===0?'checked':'')+'><b>'+t.name+'</b><strong>'+capitalPrice(t.capital)+'</strong><small>'+t.float+' акций · до ×'+t.ceiling/10+'</small><small>Владельцу '+funds(t.owner)+'% оборота</small></label>').join('')+'</div>'
}
function board(c){
  const stats=s.users.filter(u=>u.id!==c.owner&&!u.private).map(u=>{
    const exits=s.trades.filter(x=>x.code===c.code&&x.id===u.id&&x.side!=='buy')
    return {name:u.name,n:exits.length,profit:exits.reduce((a,x)=>a+x.profit,0)}
  }).filter(x=>x.n).sort((a,b)=>b.profit-a.profit)
  const rank=x=>x?x.name+' · '+sign(x.profit)+' ЛК':'—'
  const fans=c.followers??s.users.filter(u=>u.follow?.includes(c.code)).length
  return '<div class="pair">'+block('Совет директоров',
    row('Подписчиков',fans)+row('Побед в пятничном рейтинге',c.wins||0)+
    row('Лучший результат продаж',rank(stats[0]))+row('Худший результат продаж',rank(stats.at(-1)))+
    '<label>Обращение к акционерам<input id="message" maxlength="200" placeholder="Новости компании"></label>'+btn('post','Опубликовать на бирже','primary')+
    '<details><summary>Изменить оформление</summary><label>Девиз<input id="slogan" maxlength="70" value="'+esc(c.motto)+'"></label><label>Символ<select id="emblem">'+logos.map(x=>'<option '+(x===c.logo?'selected':'')+'>'+x+'</option>').join('')+'</select></label><input id="tint" aria-label="Цвет" type="color" value="'+c.color+'">'+btn('brand','Обновить','outline')+'</details>')+
    block('Программы для акционеров',
    specialControls(c)+
    (c.tender?note('Выкуп открыт до '+date(c.tender.until)):'<label>Добровольный выкуп до 10% выпуска, шт.<input id="take" type="number" min="1" value="1"></label>'+btn('tender','Открыть на час','outline')+note('Без комиссии по текущей цене в пределах курса объявления. Из свободного резерва.'))+
    expansionControls(c) )+'</div>'
}
function companyPage(){
  const c=owned(s,id)
  if(!c)return '<h1>Выпуск акций</h1>'+note('Выберите стоимость открытия и придумайте название. Взнос уйдёт в резерв компании. Начальная цена одной акции — 10 ЛК.')+
    '<form id="ipo">'+tierTable()+block('О компании',
    '<div class="pair"><label>Название<input name="name" maxlength="34" minlength="2" required placeholder="Например, Бюро прогнозов"></label><label>Код компании · 3–5 латинских букв<input name="code" pattern="[a-zA-Z]{3,5}" maxlength="5" required placeholder="BURO"></label></div>'+
    '<details class="designOptions"><summary>Описание, оформление и время запуска</summary><label>Описание<input name="about"  maxlength="140" placeholder="Чем занимается компания"></label><label>Девиз<input name="motto" maxlength="70" placeholder="Наш прогноз точен до первого события"></label>'+
    '<div class="logos">'+logos.map((x,i)=>'<label><input type="radio" name="logo" value="'+x+'" '+(!i?'checked':'')+'>'+logo({logo:x,level:0,color:'#85d7bf'})+'</label>').join('')+'<input type="color" aria-label="Цвет компании" name="color" value="#89c5ff"></div>'+
    '<label><input style="width:auto" type="checkbox" name="pre"> Открыть торги через час и собрать предварительные заявки</label></details>'+
    note('Название, девиз и код увидят участники клуба. При закрытии вернётся остаток резерва после расчётов с инвесторами. Он может быть меньше взноса.')+
    '<button class="primary" type="submit">Проверить выпуск →</button>')+'</form>'
  const t=tier(c),next=tiers[c.level+1],count=sold(c),owed=count?quote(c,'sell',count).gross:0
  const refund=Math.max(0,c.cash-owed-Object.values(c.support||{}).reduce((a,b)=>a+b,0))+c.fees
  const invested=c.capital+c.added
  const claimed=s.ledger.filter(x=>x.code===c.code&&['Доход владельца','Премия директора','Прибыль управляющего'].includes(x.reason)).reduce((n,x)=>n+x.delta,0)
  return '<h1>Моя компания</h1>'+poolPanel(c)+rewards()+block(t.name+' · '+esc(c.name),
    '<div class="brandcard l'+c.level+'" style="--brand:'+c.color+'">'+logo(c)+'<div><b>'+c.code+'</b>'+note(esc(c.motto))+'</div></div>'+
    (c.rescue?note('Пополните резерв до '+date(c.rescue)+'. Восстановите резерв до '+lk(c.capital/10)+' или компания закроется.'):'')+
    grid(label('Резерв',lk(c.cash)),label('Выкуп всех акций',lk(owed)),label('Доход к выводу',lk(c.fees)),label('Фонд дивидендов',lk(c.div)))+
    row('Результат при закрытии',delta((refund+claimed)/invested-1),sign(refund+claimed-invested)+' ЛК')+
    row('От прогнозов за всё время',lk(c.forecastFees||0))+row('Доля прибыли в резерв за всё время',lk(c.participation||0))+
    row('В обращении',count+' из '+t.float)+row('Выплачено дивидендов',lk(c.paid))+row('Комиссия владельца',funds(t.owner)+'%')+
    '<div class="actions">'+btn('claim','Получить доход','primary')+btn('reinvest','Реинвестировать','outline')+'</div>','<a href="#market/'+c.code+'">График ↗</a>')+
    board(c)+block('Капитал',next?btn('upgrade','Перейти на '+next.name+' за '+capitalPrice(next.capital-t.capital),'primary')+note('В обращение можно выпустить до '+next.float+' акций. Новый потолок — '+next.ceiling+' ЛК. Цена уже выпущенных акций сохранится. Новый потолок действует со следующего события.') :note('Достигнут максимальный уровень.'))+
    block('Управление резервом','<label>Взнос, целые ЛК<input id="deposit" type="number" min="1" value="500"></label>'+btn('fund','Пополнить резерв','outline')+
      note('Прогноз возврата при закрытии · '+lk(refund)+'. Сначала рассчитываемся с акционерами.')+btn('close','Закрыть компанию','danger'))
}
function achievements(){
  const values=progress(s,who())
  return '<h1>Достижения · '+Object.keys(who().badges).length+' / '+badges.length+'</h1>'+
    note('Для наград инвестора держите акции от 30 минут с момента покупки каждой партии. Для наград владельца компания должна проработать сутки.')+
    '<div class="achievements">'+badges.map((_,i)=>{
      const [name,desc,goal,pay]=badgeFor(s,i)
      const got=who().badges[i]!=null
      return '<section class="'+(got?'done':'')+'"><div class="bar"><h3>'+name+'</h3><span class="pill">'+(got?'✓ ':'')+(pay?'+'+pay+' ЛК':'Значок')+'</span></div>'+note(duo&&smallGoals[i]||desc)+
      '<progress value="'+(got?goal:values[i])+'" max="'+goal+'"></progress><small>'+(got?'Получено · '+date(who().badges[i]):Math.min(goal,values[i])+' / '+goal)+'</small></section>'
    }).join('')+'</div>'
}
function feed(){
  const events=[...s.news.map(x=>({...x,detail:esc(x.text)})),...active().flatMap(c=>c.points.filter(p=>p.price!==p.prev).slice(-12).map(p=>({t:p.t,code:c.code,detail:esc(p.reason)+' · '+delta(p.price/p.prev-1)})))]
    .sort((a,b)=>b.t-a.t).slice(0,40)
  return '<h1>Лента событий</h1>'+block('На бирже',events.map(x=>'<article><small>'+date(x.t)+'</small>'+(active().some(c=>c.code===x.code)?'<a href="#market/'+x.code+'">'+x.code+'</a>':esc(x.code||'ЛУЗ'))+' · '+x.detail+'</article>').join('')||note('Здесь появятся сделки, новости и выплаты.'))+
    fold('Участники и подписки',social())+fold('Как играют владельцы',managementBoard())
}
function rules(){
  return '<h1>Как устроена биржа</h1><p><a href="'+(site?'/exchange':'')+'/balance.html" >Баланс за 180 дней · результаты симуляции ↗</a></p>'+block(site?'Игровые ЛК':'Локальный эксперимент',
    note(site?'Используется общий баланс казино. Доли меньше 1 ЛК сохраняются на бирже. Вклады могут принести убыток.':localClub?'Только тестовые ЛК. Вход по личной ссылке. Выбирайте личный кошелёк или вклады в меню «Игры». Результаты поступают из локальной базы казино.':'Здесь только тестовые ЛК. У каждого игрока 125 000 ЛК до стартовых сделок. В меню справа можно переключаться между 12 участниками. В «Сценариях» доступны тестовые раунды и ускорение времени. Данные не отправляются на Лузбет.')+
    note('Первый курс — 10 ЛК. Курс меняется сразу. Все события пятиминутки пересчитываем вместе от её начала. На графике сохраняются цены сделок и события. Без новых событий курс стоит. Если владелец неактивен двое суток, учитываем это один раз. После возвращения начисляется небольшой импульс.')+
    note(localClub?'На курс влияют результаты завершённых игр, активность владельца, сделки и резервы.':'Учитываем чистый результат, серию удачных и неудачных интервалов, крупные раунды, результат суток, капитал, викторины, челленджи, пасхалки, награды, лидерство, банкротство и восстановление. Административные начисления и биржевые доходы курс не разгоняют. Сильные серии усиливают последующие события.'))+
    rewards()+block('Прогнозы на курс',note('Одиночный прогноз стартует сразу. Синяя линия показывает базовый курс без прямого эффекта сделок. В режиме «До первого движения» сравниваем её со стартом каждые пять минут до первого изменения, максимум сутки. Для 15, 30 и 60 минут важен только итоговый курс.')+
      note('Отдельный банк начинает со 100 000 ЛК. Он резервирует выигрыш и комиссию до приёма прогноза. Для одиночной ставки действует коэффициент от ×1,35 до ×3,50. При равных условиях он равен ×1,90. Перед подтверждением видны выплата с учётом ставки и чистый выигрыш. В разделе «Банк» показаны доступные лимиты. Владелец получает 2,5% от ставки при любом результате без ничьей.')+
      note('В дуэли нужно найти соперника за '+(club?'сутки':'15 минут')+'. До подбора можно отменить ставку. Старт на следующем шаге, победителю 1,95 ставки, владельцу 2,5% банка дуэли. Без соперника, при равенстве, закрытии или санации ставки возвращаются. Один прогноз на компанию, до трёх одновременно.')+
      note('Статус «В игре» появляется после старта сессии или игрового раунда, гаснет при завершении или через 15 минут без раундов. Подписчики получают одно уведомление в начале сессии.'))+
    block('Как меняется риск',note('За последние сутки считаем чистые покупки и продажи разных игроков. Если направление совпадает с новым событием, от двух активных участников импульс усиливается максимум на 18%. При концентрации больше половины выпуска у одного человека рост замедляется. После сильного роста плохие новости влияют сильнее.')+
    note('При высоком курсе изменения сглажены, кроме серий из пяти и более прибыльных интервалов. Репутация зависит от доли прибыльных дней за неделю и месяц. Участники замкнутой цепочки владения не получают комиссии по таким сделкам.')+
    note('Директор недели получает 10 баллов за прибыльный день, 3 за каждого акционера со стажем от 30 минут и 1 за день с обычными дивидендами. Подведение итогов в пятницу в 18:00 по Кипру.'))+
    block('Покупка и продажа',note('Цена каждой следующей акции растёт по мере разбора выпуска. При продаже используется та же шкала в обратную сторону. Собственные акции покупать нельзя. За сделку удерживается 3% с округлением вверх до сотой ЛК. Доля владельца зависит от уровня компании. Срок в 30 минут считается для каждой партии отдельно. Первыми продаются самые ранние покупки. При ранней продаже её часть сгорает. При взаимном владении выплат нет. Лимит с одного игрока за день — 1% капитала. Ещё 0,5% идут в фонд дивидендов. Остаток поступает в резерв. При обычной продаже ещё 10% новой прибыли после комиссий пополняют резерв компании. Убытки прошлых обычных продаж этой акции сначала вычитаются. При закрытии компании и специальном выкупе этой доли нет.')+
    note('Лимитные и стоп-заявки обрабатываются в порядке создания. Лимит сравнивается с худшей ценой пакета до комиссии. Стоп превращается в продажу по доступной цене. Срок — семь суток. Заявки не блокируют деньги или акции, поэтому при нехватке средств ждут. Таймер работает, пока локальный сервер запущен. При перезапуске он догоняет пропущенные интервалы.'))+
    block('Выкуп и доходы',note('Потолки ×10, ×15, ×25 и ×50 — пределы курса. При пересчёте цена ограничена обеспечением. Владелец получает только накопленную комиссию. В полночь по Кипру распределяем до 15% положительного результата игровых событий за день из уже накопленного фонда дивидендов, по времени владения каждой акцией, включая уже проданные. Для полной выплаты нужна хотя бы одна акция-сутки. Фонд получает 80% торговой комиссии, оставшейся после доли владельца; остальное укрепляет резерв компании.')+
    note('Если резерв падает ниже 10% капитала, покупки приостанавливаются на сутки для пополнения. При закрытии весь пакет выкупается по шкале цен без комиссии. Сумма делится пропорционально долям, затем из остатка возвращается помощь акционеров, остальное получает эмитент. Нераспределённая часть фонда дивидендов выводится из оборота.'))
}
const pages={...(localClub?{casino:['Игры',lobby]}:{}),market:['Рынок',market],portfolio:['Портфель',portfolio],feed:['Лента событий',feed],orders:['Заявки',orders],company:['Компания',companyPage],achievements:['Награды',achievements],rules:['Правила',rules]}
const smallGoals={6:'Удержать пакет 3 дня',10:'Спустя сутки держать убыточный пакет',11:'Спустя сутки держать прибыльный пакет',14:'Удержать инвестора 5 дней',15:'Удержать инвестора 8 дней',31:'Продать в два разных дня',46:'Удержать инвестора 10 дней',54:'Подписаться и сохранить сигналы для этой компании',56:'Продать с прибылью в три разных дня',58:'Удержать пакет 5 дней'}
function roundText(m,single){
  return (single?'':'На подбор пары до суток. Затем начинается ожидание раунда. ')+roundRule.replace('до недели',m===30240?'до 21 дня':'до недели')
}
function rewards(){
  if(!club)return ''
  const u=who(),rows=clubPreview(s).filter(x=>x.id===id)
  const total=rows.reduce((n,x)=>n+x.amount,0)
  return block('Выплаты за день',grid(label('Ожидается к полуночи',lk(total)),label('Остаток общего фонда',lk(clubBalance(s))),label('Получено из фонда',lk(u.clubPaid||0)),label('Лучший день',lk(u.clubBest||0)))+
    rows.map(x=>row(x.code+' · '+(x.owner?'премия директора':'дивиденды'),lk(x.amount))).join('')+
    (u.clubDay?row('Последняя выплата за '+u.clubDay,lk(u.clubLast)):'')+
    note(clubBalance(s)?'Оценка меняется до 00:00 по Кипру. Лимит на все компании вместе — 10 000 ЛК за день.':'Фонд исчерпан. Обычные дивиденды и торговля продолжаются.')+
    '<details><summary>Как получить выплату</summary>'+
    note('Владелец получает 40% положительного итога личных раундов за день. Ещё 60% делятся между независимыми акционерами пропорционально акциям. Если их меньше трёх, каждая получает треть этой доли.')+
    note('Купите акции минимум за 30 минут до первого раунда дня и держите до полуночи. Закрытые компании и компании с нехваткой резерва не участвуют. При нехватке средств выплаты уменьшаются пропорционально.')+
    note(localClub?'Бюджет премий накапливается до 15 000 ЛК. Раз в день добавляется 0,25% свободного остатка фонда. На возвраты доступно до 1% отдельного фонда в день. В полночь 20% прироста исторического максимума чистого результата казино идут на премии и 10% на возвраты. Пополнения не гарантированы.':'При +25 000 ЛК за день директор и единственный независимый инвестор с тремя акциями могут получить по 10 000 ЛК. Тестовый фонд стартует со 150 000 ЛК на весь рынок и автоматически не пополняется.')+'</details>')
}
function clubBar(){
  const offers=(s.forecasts||[]).filter(d=>!d.start&&!member(d)&&!s.forecasts.some(f=>f.code===d.code&&member(f))&&!linked(s,s.list.find(c=>c.code===d.code),id))
  const live=active().filter(c=>playing(c,s.t))
  return '<div class="duet"><b>'+active().length+' комп. · в игре '+live.length+'</b> '+(offers.length?'Дуэли · '+offers.map(d=>'<a href="#market/'+d.code+'">'+d.code+' '+lk(d.stake)+'</a>').join(' · '):'Можно играть против банка. Для редких сессий выберите ожидание до 21 дня.')+'</div>'
}
function toolbar(){
  const key='brief'+prefix+id, today=local(s.t).slice(0,10)
  const fresh=localStorage[key]!==today
  if(localClub)return '<div class="actions desk"><a href="#casino">Играть →</a>'+btn('guide','Как играть','text')+btn('digest',fresh?'● Сводка дня':'Сводка','text')+btn('records','Рекорды','text')+btn('logout',site?'В казино':'Выйти','text')+'</div>'+(tab()==='market'?clubBar():'')
  return '<div class="actions desk">'+['five','six'].map((k,i)=>prefix==='/'+k?'<b>Рынок · '+(5+i)+' игроков</b>':'<a href="/'+k+'/">На '+(5+i)+' игроков</a>').join('')+'<a href="'+(duo?'/':'/duo/')+'">'+(duo?'← Общий рынок':'Рынок на двоих →')+'</a>'+
    btn('guide','Как играть','text')+btn('digest',fresh?'● Сводка дня':'Сводка','text')+btn('records','Рекорды','text')+'</div>'+
    (s.paused?note('Пауза · первый игрок может продолжить торги в сценариях'):'')+
    (club&&tab()==='market'?clubBar():'')+
    (duo&&tab()==='market'?'<div class="duet"><b>На двоих · '+who().name+'</b> '+(company()?.owner===id?'Начните сессию и проведите раунд через «Сценарии».':'Оставьте прогноз до раунда и закройте вкладку. Для проверки переключитесь на владельца и переведите часы на 5 минут перед раундом.')+'</div>':'')+
    (fresh&&tab()==='market'?note(summaryLine()):'')
}
function summaryLine(){
  const u=who(),old=u.history?.findLast(x=>x.t<=s.t-day)
  const total=portfolioStats(s,id).pnl
  return (old?'За сутки · '+sign(total-old.pnl):'Портфель с открытия · '+sign(total))+' ЛК · '+(u.alerts?.[0]?esc(u.alerts[0].message):'Новых сигналов нет')
}
function digest(){
  localStorage['brief'+prefix+id]=local(s.t).slice(0,10)
  const u=who(),w=weekly(s),rank=w.ranks.findIndex(r=>r.name===u.name)
  const rows=s.ledger.filter(x=>x.id===id&&x.t>s.t-day)
  const sum=re=>rows.reduce((n,x)=>n+(re.test(x.reason)?x.delta:0),0)
  modal('Мои 24 часа',note(summaryLine())+row('Дивиденды',lk(sum(/дивиденд/i)))+row('Прогнозы · движение ЛК',lk(sum(/прогноз|возврат ставки/i)))+
    row('Место по продажам за неделю',rank<0?'—':rank+1)+row('Лидер недели',w.movers[0]?.code||'—')+
    (u.alerts||[]).slice(0,5).map(x=>row(x.code,esc(x.message))).join(''))
}
function guide(c){
  if(bridge)return modal('Как начать на бирже',introText()+note('Нажмите на компанию, чтобы открыть график. В портфеле можно проверить результат и продать акции. Открывать свою компанию для этого не нужно.')+'<a href="#rules">Все правила →</a>')
  if(localClub)return modal('Как начать',note('В разделе «Игры» доступны личный кошелёк и разрешённые игры компании. В «Рынке» выберите компанию и нажмите «Вложить ЛК» или купите акции отдельно. Укажите максимальную ставку и список игр. После каждого раунда прибыль зачисляется автоматически.')+'<a href="#casino" data-act="dismiss">Выбрать игру →</a>')
  const director=c?.owner===id
  modal('Первая сессия',!c?'<a href="#company">Откройте компанию</a>':director?
    note('Сообщите подписчикам о начале игры. В «Сценариях» проведите тестовый раунд, затем переведите часы на 5 минут. Доход можно забрать во вкладке компании.')+btn('practice','К статусу','primary','[data-act=session]'):
    note('1. Выберите объём и проверьте комиссию. Продажа сразу после покупки обычно убыточна.')+btn('practice','К покупке','outline','#qty')+
    note('2. Можно прогнозировать без акций. Направление определяет синяя линия. При равенстве деньги возвращаются.')+btn('practice','К прогнозу','primary','.prediction')+
    note('3. Оставьте заявку или сигнал. Сервер продолжит расчёт без вкладки. Результат появится в портфеле.'))
}
function projection(c,q){
  const estimates=[-.2,.2].map(d=>{
    const mock={...c,base:Math.min(tier(c).ceiling*100,Math.max(50,Math.round(c.base*(1+d)))),book:{...c.book,prior:{n:qty(c,id)},[id]:{n,cost:q.net}}}
    return row('База '+pct(d),sign(quote(mock,'sell',n,id).net-q.net)+' ЛК')
  })
  return '<details><summary>Если курс изменится на 20%</summary>'+estimates.join('')+note('Оценка отдельной покупки после комиссий при прежнем лимите цены, без дивидендов и старых партий.')+'</details>'
}
function signals(c){
  const w=who().watch?.[c.code]||{}
  const field=(k,t,v)=>'<label>'+t+'<input type="number" min="0" step="0.01" id="'+k+'" value="'+(v||0)+'"></label>'
  modal('Сигналы · '+c.code,note('Ноль отключает порог. Максимум для просадки отсчитывается с сохранения или последнего сигнала.')+
    field('above','Рост до, ЛК',w.above/100)+field('below','Падение до, ЛК',w.below/100)+field('drop','Просадка, целые %',w.drop)+
    '<label><input type="checkbox" id="stock" '+(w.stock?'checked':'')+'> Акции снова есть</label><label><input type="checkbox" id="newIPO" '+(who().ipo?'checked':'')+'> Все новые размещения</label>'+btn('saveWatch','Сохранить','primary'))
}
function compare(){
  const series=active().map(c=>{
    const a=Array.from({length:25},(_,i)=>c.points.findLast(x=>x.t<=s.t-(24-i)*3600000)?.price)
    return {c,a:a.map(v=>v?v/a.find(Boolean)-1:null)}
  })
  const scale=Math.max(.01,...series.flatMap(x=>x.a.map(Math.abs)))
  modal('Изменение за 24 часа','<svg viewBox="0 0 500 180"><path stroke="#8293a8" d="M10 90H490"/>'+series.map(({c,a})=>'<polyline stroke="'+c.color+'" stroke-width="3" fill="none" points="'+a.map((v,i)=>v==null?'':(10+i*20)+','+(90-80*v/scale)).join(' ')+'"/>').join('')+'</svg>'+series.map(({c,a})=>row('<b style="color:'+c.color+'">'+c.code+'</b>',pct(a.at(-1)))).join('')+note('Почасовые точки относительно первой доступной цены. Средняя линия — 0%.'))
}
const exits=()=>s.trades.filter(x=>x.id===id&&x.side==='sell').sort((a,b)=>b.profit-a.profit)
function records(){
  const list=exits(),u=who(),w=weekly(s)
  let high=0,fall=0
  for(const c of s.list){
    let i=0
    for(const p of c.points){
      while(c.points[i+1]?.t<=p.t-3600000)i++
      high=Math.max(high,p.price)
      fall=Math.min(fall,p.price/c.points[i].price-1)
    }
  }
  modal('Мои рекорды',row('Серия прогнозов',u.bestRun||0)+(u.missed?row('Рост после выхода · '+u.missed.code+' за 24 ч',lk(u.missed.diff))+note('Разница котировок на проданный объём без комиссий и влияния сделки.'):'')+row('Лучший прогноз',lk(u.bestBet?u.bestBet.paid-u.bestBet.stake:0))+
    (list.length?row('Лучшая продажа · '+list[0].code,lk(list[0].profit))+row('Худшая продажа',lk(list.at(-1).profit))+btn('card','Скачать карточку PNG','outline'):'')+
    '<h3>Рынок</h3>'+row('Рекорд цены',lk(high))+row('Худшее изменение за час',pct(fall))+row('Инвестор недели',w.ranks[0]?.name||'—')+row('Директор недели',w.directors[0]?.score?w.directors[0].name:'—')+
    '<h3>Архив компаний</h3>'+(s.list.filter(c=>c.closed).map(c=>row(esc(c.name),local(c.closed))).join('')||note('Закрытых компаний нет')))
}
function card(){
  const x=exits()[0],canvas=document.createElement('canvas')
  canvas.width=1000;canvas.height=540
  const g=canvas.getContext('2d')
  g.fillStyle='#0c2036';g.fillRect(0,0,1000,540)
  ;['ЛУЗБИРЖА   /   '+who().name+'   /   '+x.code,sign(x.profit)+' ЛК',pct(x.profit/x.basis)+'   ·   '+x.n+' шт.   ·   '+Math.floor(x.age/60000)+' мин','Вложено '+lk(x.basis)+'   /   Получено '+lk(x.net),local(x.t)+'   ·   Тестовые ЛК'].forEach((line,i)=>{
    g.font='bold '+(i===1?80:32)+'px sans-serif';g.fillStyle=i===1?'#77e4c2':'white';g.fillText(line,60,85+i*96,880)
  })
  const a=document.createElement('a');a.download=x.code+'.png';a.href=canvas.toDataURL();a.click()
}
function joke(c){
  const subjects=['Финдиректор','Биржевой кот','Младший брокер','Главный оптимист','Аналитик из лифта','Сосед по офису','Дежурный пессимист','Стажёр','Аудитор','Акционер с одной бумагой','Директор по кофе','Глава комитета по панике','Кассир','Специалист по свечам','Председатель балкона','Экономист из чата']
  const lines=['объявил об обратном выкупе обеда.','нашёл точку входа. На двери написано «выход».','хеджирует риски второй работой.','попросил график вести себя прилично.','перевёл активы в печенье. Ликвидность отличная.','считает, что дно пора мыть.','купил на слухах. Слухи оказались платными.','видит двойную вершину. Пора менять очки.','отложил панику до конца обеда.','диверсифицировал портфель двумя карманами.','обещал держать до пятницы. Год уточняется.','вышел в кэш и забыл пароль от банкомата.','открыл длинную позицию на диване.','пересмотрел прогноз. Теперь он вчерашний.','нашёл поддержку в семейном чате.','закрыл квартал на ключ.']
  const k=Math.floor(Date.now()/10000)%256
  const event=c.points.at(-1)
  const intro=event.price>event.prev?'На подъёме':event.price<event.prev?'На спаде':'Без перемен'
  return intro+' · '+c.code+' · '+lk(unit(c))+' · '+subjects[k%16]+' '+lines[(k*7+Math.floor(k/16))%16]
}
const primary=['market','portfolio','company']
function moreMenu(){
  const links=[['orders','Заявки и сделки'],['casino','Игры на вклады'],['/profile/exchange','Достижения'],['feed','Лента событий'],['rules','Правила']]
  modal('Ещё на бирже','<div class="extraLinks">'+links.map(([key,title])=>'<a href="#'+key+'">'+title+' <span>›</span></a>').join('')+
    btn('digest','Сводка дня','text')+btn('records','Рекорды','text')+'</div>')
}
let lastSection=''
function render(){
  const view=tab()
  $('#balance').textContent=lk(who().cash)
  if(localClub){$('#lab').hidden=true;$('#person').disabled=true}
  $('#person').innerHTML=s.users.map(u=>'<option value="'+u.id+'" '+(u.id===id?'selected':'')+'>'+u.name+'</option>').join('')
  const opened=lastSection===currentHash()?[...root.querySelectorAll('.fold')].map(d=>d.open):[]
  lastSection=currentHash()
  $('#nav').innerHTML=bridge?primary.map(k=>'<a href="#'+k+'" '+(k===view||k==='portfolio'&&view==='orders'?'aria-current="page"':'')+'>'+pages[k][0]+'</a>').join('')+btn('extras','Ещё','text'):Object.entries(pages).map(([k,[v]])=>'<a href="#'+(bridge&&k==='achievements'?'/profile/exchange':k)+'" '+(k===view?'aria-current="page"':'')+'>'+v+'</a>').join('')
  ;(bridge?root.host:document.body).classList.toggle('paper',localStorage.paper==='1')
  $('#main').innerHTML=(bridge?(primary.includes(view)?'':'<a class="backMarket" href="'+(view==='orders'?'#portfolio">← Портфель':'#market">← Рынок')+'</a>'):toolbar())+(Object.hasOwn(pages,view)?pages[view][1]:market)()
  root.querySelectorAll('.fold').forEach((d,i)=>{d.open=!!opened[i]})
  for(const slot of root.querySelectorAll('[data-owner]')){
    const c=s.list.find(x=>x.code===slot.dataset.owner)
    slot.append(avatarEl(c.ownerAvatar,s.users[c.owner].name))
  }
  preview()
}
function modal(title,content){
  const d=$('#dialog')
  d.innerHTML='<div class="bar"><h2>'+title+'</h2>'+btn('dismiss','×','x')+'</div>'+content
  if(!d.open)d.showModal()
}
let pending
function expansionControls(c){
  const options=expansions(c)
  return '<h3>Допэмиссия</h3>'+note('Выпущено '+tier(c).float+' из '+10*tiers[c.level].float+'. Взнос из кошелька поступит в резерв компании.')+
    (options.length?options.map(({n,cost})=>btn('expand','+'+n+' шт. · '+lk(cost),'outline',n)).join(' '):note('Достигнут предел этого уровня.'))
}
function specialControls(c){
  const eligible=s.users.reduce((n,u)=>n+(linked(s,c,u.id)?0:matured(s,c.book[u.id])),0)
  return note('Личный кошелёк '+lk(who().cash)+' · Комиссия '+lk(c.fees))+
    '<label>Спецдивиденды, общая сумма в ЛК<input id="special" required type="number" min="0.01" step="0.01" value="1"></label>'+
    (sold(c)?btn('bonus','Выплатить из кошелька','primary','wallet')+
      note('Сразу всем акционерам пропорционально доле. Акций у держателей — '+sold(c)+'.')+
      (c.fees&&eligible?btn('bonus','Распределить из комиссии','outline','fees'):'')+
      note('Из комиссии — только независимым акционерам со стажем от 30 минут. Подходящих акций — '+eligible+'.'):
      note('Пока нет акционеров.'))
}
function confirmAction(title,text,a,after){
  pending={a,after}
  modal(title,note(text)+btn('confirm','Подтвердить','primary'))
}
function lab(){
  modal('Тестовые сценарии',note('Событие сразу меняет расчёт курса выбранной компании. Изменения касаются только локального стенда.')+
    (id===0?'<label>Лимит одиночного прогноза<select id="adminLimit">'+stakes.filter(x=>!club||x<=100).map(x=>'<option '+(x===(s.adminLimit??(club?100:250))?'selected':'')+'>'+x+'</option>').join('')+'</select></label><label><input id="pause" type="checkbox" '+(s.paused?'checked':'')+'> Пауза рынка и часов</label>'+btn('admin','Применить','outline')+(s.flags||[]).slice(0,4).map(x=>note(date(x.t)+' · '+x.code+' · серия побед · '+s.users[x.id].name)).join(''):'')+
    (prefix&&!owned(s,id)?note('Для раунда выберите владельца в шапке биржи.'):'<label>Компания<select id="target">'+active().filter(x=>!prefix||x.owner===id).map(c=>'<option '+(company()===c?'selected':'')+'>'+c.code+'</option>').join('')+'</select></label>'+
    '<label>Результат раунда, ЛК<input type="number" id="profit" value="1500" step="1"></label>'+
    '<div class="actions">'+btn('event','Провести раунд','primary','game')+btn('event','Викторина','outline','quiz')+btn('event','Ачивка','outline','achievement')+btn('event','Пасхалка','outline','egg')+btn('event','Челлендж','outline','challenge')+btn('event','Секретная награда','outline','secret')+btn('event','Лидер дня','outline','leader')+btn('event','Банкротство','outline','broke')+btn('event','Восстановление','outline','recovery')+'</div>'+
    '<label>Номер события для защиты от повторов (необязательно)<input id="roundId" maxlength="80"></label>')+
    '<h3>Перевести часы · '+local(s.t)+'</h3><div class="actions">'+[[1,'+ 5 минут'],[3,'+ 15 минут'],[6,'+ 30 минут'],[12,'+ час'],[288,'+ сутки'],[2016,'+ неделя']].map(([v,t])=>btn('advance',t,'outline',v)).join('')+'</div>'+
    note('Время общее для всех вкладок. Можно оставить заявку, сменить игрока и проверить её исполнение.')+btn('reset','Сбросить тестовый рынок','danger'))
}
$('#lab').onclick=lab
$('#person').onchange=e=>{id=Number(e.target.value);sessionStorage.setItem(role,id);side='buy';n=1;render()}
root.addEventListener('input',e=>{if(['qty','kind','limit'].includes(e.target.id))preview()})
function updateExposure(e){
  if(!['capitalIn','protect'].includes(e.target.id))return
  const input=$('#capitalIn'),value=Number(input.value),protect=Number($('#protect').value)
  input.setCustomValidity('')
  $('#exposure').textContent=!Number.isSafeInteger(value)||value<1?'Введите целую сумму в ЛК.':value>100000||value*100>who().cash?'Доступно до '+lk(Math.min(10000000,Math.floor(who().cash/100)*100))+'.':'Можно потерять до '+lk(value*(100-protect))+'. Защищено '+lk(value*protect)+'.'
}
root.addEventListener('input',updateExposure)
root.addEventListener('change',updateExposure)
root.addEventListener('submit',e=>{
  e.preventDefault()
  const a=Object.fromEntries(new FormData(e.target));a.level=Number(a.level);a.type='open';a.confirmedLK=tiers[a.level].capital
  confirmAction('Выпустить '+esc(a.code.toUpperCase())+'?',esc(a.name)+' · в резерв перейдёт '+capitalPrice(a.confirmedLK)+'.',a,()=>{selected=a.code.toUpperCase();justOpened=selected;setTimeout(()=>justOpened='',2000);navigate('market/'+selected)})
})
root.addEventListener('pointerover',e=>{
  const g=e.target.closest('[data-hint]')
  if(g&&$('#hint'))$('#hint').textContent=g.dataset.hint
})
root.addEventListener('click',e=>{
  const button=e.target.closest('[data-act]')
  if(!button||busy)return
  const {act:type,key}=button.dataset,c=company(),mine=owned(s,id)
  switch(type){
    case 'gotIntro':localStorage.setItem('marketIntro13/'+id,'done');render();break
    case 'openTrade':case 'openFunds':case 'openForecast':{
      navigate('market/'+key)
      if(type==='openTrade'){
        $('.ticket')?.scrollIntoView({block:'center'})
        break
      }
      const target=type==='openFunds'?$('.poolControls'):$('.prediction')
      if(!target)break
      target.closest('details').open=true
      target.scrollIntoView({block:'center'})
      if(type==='openFunds'&&!company().pool?.[id]?.balance)target.querySelector('[data-act=invest]')?.click()
      break
    }
    case 'quickAmount':
      $('#capitalIn').value=key
      $('#capitalIn').dispatchEvent(new Event('input',{bubbles:true}))
      break
    case 'logout':if(site){location.hash='/lobby';break}sessionStorage.removeItem('clubToken');location.replace('/');break
    case 'policy':modal('Условия · '+c.code,terms(c.pool[id])+btn('savePolicy','Применить','primary'));break
    case 'savePolicy':send({type:'policy',code:c.code,...readTerms()},'Лимиты обновлены');break
    case 'invest':
      modal('Вклад · '+c.code,note(esc(s.users[c.owner].name)+' играет на ваш вклад. Вы получаете 90% новой прибыли своей доли после покрытия прошлых потерь.')+
        '<label>Сумма в ЛК<input type="number" min="1" step="1" id="capitalIn" inputmode="numeric" placeholder="Например, 500"></label>'+
        '<div class="quickAmounts">'+[100,500,1000,5000].map(x=>'<button type="button" data-act="quickAmount" data-key="'+x+'" '+(x*100>who().cash?'disabled':'')+'>'+x.toLocaleString('ru')+'</button>').join('')+'</div>'+
        '<label>Защитить от ставок<select id="protect"><option value="50">Половину · 50%</option><option value="25">25%</option><option value="75">75%</option><option value="0">Без защиты</option></select></label>'+
        '<p id="exposure" aria-live="polite">Введите сумму, чтобы увидеть возможную потерю.</p>'+
        note('Защищённые ЛК не приносят прибыль. Остаток можно забрать между раундами. До возврата вклада прогнозы по этой компании недоступны.')+
        terms(c.pool?.[id])+btn('reviewPool','Проверить вклад','primary'))
      break
    case 'reviewPool':{
      const value=Number($('#capitalIn').value)
      if(!Number.isSafeInteger(value)||value<1||value>100000||value*100>who().cash){$('#capitalIn').oninput=e=>e.target.setCustomValidity('');$('#capitalIn').setCustomValidity('Введите целую доступную сумму от 1 до 100 000 ЛК');$('#capitalIn').reportValidity();break}
      const protect=Number($('#protect').value)
      confirmAction('Вложить '+lk(value*100)+' в '+c.code+'?', 'Под риском '+lk(value*(100-protect))+'. Защищено '+lk(value*protect)+'. Ваша доля новой прибыли — 90% от результата вашей части ставки.',{type:'invest',code:c.code,value,protect,...readTerms()})
      break
    }
    case 'exitPool':confirmAction('Забрать остаток?',lk(c.pool[id].balance)+' вернутся в кошелёк.',{type,code:c.code});break
    case 'poolMove':{
      const firm=tab()==='company'?mine:c
      const t=firm.table,pick=t.game==='mines'&&key!=='cash'?Number(key):key
      send({type:'poolGame',code:firm.code,table:t.key,pick},'Ход принят',()=>poolResult(firm.code))
      break
    }
    case 'flip':{
      const firm=tab()==='company'?mine:c
      const input=$('#poolStake'),stake=Math.round(Number(input.value)*100)
      if(!input.reportValidity()||!stake||($('#poolParam')&&!$('#poolParam').reportValidity()))break
      const value=Number($('#poolParam')?.value),v=$('#poolPick')?.value??key
      const pick=/^\d+$/.test(v)?Number(v):v
      const a={type:'poolGame',code:firm.code,stake,game:poolGame,pick}
      if(poolGame==='dice')a.chance=value
      if(poolGame==='crash')a.target=Math.round(value*100)
      if(poolGame==='mines')a.mines=value
      const option=$('#poolPick')?.selectedOptions[0].textContent||key&&faceName(key)||''
      confirmAction(games[poolGame]+' · '+lk(stake),option+' '+(value||'')+' · '+firm.code+'. Риск инвесторов до '+lk(stake)+'. Максимальная выплата за раунд 5 млн ЛК.',a,()=>poolResult(firm.code))
      break
    }
    case 'watch':signals(c);break
    case 'saveWatch':send({type:'watch',code:c.code,above:Math.round($('#above').value*100),below:Math.round($('#below').value*100),drop:+$('#drop').value,stock:$('#stock').checked,ipo:$('#newIPO').checked},'Сигналы сохранены');break
    case 'compare':compare();break
    case 'theme':localStorage.paper=localStorage.paper==='1'?'0':'1';render();break
    case 'digest':$('#dialog').close();digest();break
    case 'extras':moreMenu();break
    case 'guide':guide(c);break
    case 'practice':{
      $('#dialog').close()
      const focus=()=>root.querySelector(key)?.scrollIntoView({block:'center'})
      if(tab()==='market')focus()
      else if(bridge){navigate('market');focus()}
      else {addEventListener('hashchange',focus,{once:true});location.hash='#market'}
      break
    }
    case 'records':$('#dialog').close();records();break
    case 'card':card();break
    case 'admin':send({type,limit:+$('#adminLimit').value,pause:$('#pause').checked},'Настройки применены');break
    case 'session':send({type,code:c.code,active:!playing(c,s.t)},playing(c,s.t)?'Игра завершена':'Подписчики получили уведомление');break
    case 'mode':solo=key==='solo';if(club&&solo)stake=Math.min(stake,100);minutes=club?10080:solo?1440:15;render();break
    case 'stake':stake=Number(key);render();break
    case 'horizon':minutes=Number(key);render();break
    case 'withdrawForecast':send({type,code:c.code,key:Number(key)},'Ставка возвращена');break
    case 'joinForecast':case 'forecast':{
      const offer=type==='joinForecast'?s.forecasts.find(d=>d.key===Number(key)):null
      const a={type:'forecast',mode:solo&&!offer?'solo':'pair',code:c.code,direction:offer?(offer.players.up==null?'up':'down'):key,minutes:offer?.minutes??minutes,stake:offer?offer.stake/100:stake,match:offer?.key}
      const single=a.mode==='solo'
      a.odds=single?soloQuote(s,c,a.direction,id).odds:195
      const rule=a.minutes>=10080?roundText(a.minutes,single):single?(a.minutes===1440?'До первого изменения на пятиминутной отметке, максимум сутки.':'Срок '+term(a.minutes)+'.'):'Старт после подбора пары на следующей пятиминутке.'
      confirmAction(c.code+' · '+directionText(a.direction==='up')+' · '+term(a.minutes),'Ставка '+a.stake+' ЛК · '+factor(a.odds)+'. Выплата '+lk(prize(a.stake*100,single,a.odds))+', чистый выигрыш '+lk(prize(a.stake*100,single,a.odds)-a.stake*100)+'. При проигрыше ставка теряется. '+(single&&a.minutes<10080?'Старт сейчас по '+lk(c.base)+'. ':'')+rule,a)
      break
    }
    case 'enlarge':enlarged=!enlarged;render();break
    case 'follow':send({type,code:key},'Подписки обновлены');break
    case 'privacy':send({type},'Видимость обновлена');break
    case 'brand':send({type,code:mine.code,motto:$('#slogan').value,color:$('#tint').value,logo:$('#emblem').value},'Стиль обновлён');break
    case 'post':send({type,code:mine.code,message:$('#message').value},'Обращение опубликовано');break
    case 'bonus':case 'expand':case 'tender':{
      const value=Number($('#special').value),count=Number($('#take')?.value)
      if(type==='bonus'){
        const input=$('#special')
        input.max=(key==='wallet'?who().cash:mine.fees)/100
        if(!input.reportValidity())break
        confirmAction(button.textContent,'Списать '+lk(Math.round(value*100))+(key==='wallet'?' из личного кошелька':' из комиссии')+' и сразу выплатить акционерам '+mine.code+'?',{type,code:mine.code,value,source:key})
        break
      }
      if(type==='expand'){
        const {n,cost}=expansions(mine).find(x=>x.n===Number(key))
        confirmAction('Выпустить ещё '+n+' акций?', 'Объём выпуска вырастет с '+tier(mine).float+' до '+(tier(mine).float+n)+'. Из кошелька в резерв перейдёт '+lk(cost)+'.',{type,code:mine.code,shares:n,cost})
        break
      }
      confirmAction(button.textContent,'Выкуп до '+count+' шт. по цене до '+lk(unit(mine)),{type,code:mine.code,value,n:count})
      break
    }
    case 'accept':confirmAction('Обратный выкуп',button.textContent,{type,code:c.code,total:Number(key)});break
    case 'dismiss':$('#dialog').close();break
    case 'range':range=Number(key);render();break
    case 'more':showAll=!showAll;render();break
    case 'side':side=key;n=1;render();break
    case 'minus':case 'plus':$('#qty').value=Math.max(1,n+(type==='plus'?1:-1));preview();break
    case 'trade':{
      const a={type,code:c.code,side,n,total:Number(key)}
      if(side==='buy'&&n>=tier(c).float*.3)confirmAction('Крупная покупка',n+' шт. за '+lk(a.total)+'. Сумма включает комиссию. Можно потерять всю стоимость покупки.',a,()=>{n=1})
      else confirmAction(side==='buy'?'Купить акции '+c.code+'?':'Продать акции '+c.code+'?',n+' шт. · '+(side==='buy'?'спишется ':'вы получите ')+lk(a.total)+'. Комиссия учтена.'+(side==='buy'?' Цена может упасть. Вы рискуете суммой покупки.':''),a,()=>{n=1})
      break
    }
    case 'place':{
      const price=Math.round(Number($('#limit').value)*100),stop=$('#kind').value==='stop'
      if(!Number.isSafeInteger(price)||price<1){notice('Укажите цену за акцию');break}
      const terms=stop?'Продажа при падении до '+lk(price)+'. Фактическая цена может быть ниже.':(side==='buy'?'Купить не дороже ':'Продать не дешевле ')+lk(price)+' за акцию до комиссии.'
      confirmAction('Оставить заявку на '+n+' шт.?',terms+' Срок 7 дней. Заявка может исполниться без вас.',{type:'order',code:c.code,side:stop?'stop':side,n,price},()=>navigate('orders'))
      break
    }
    case 'cancel':send({type,key:Number(key)},'Заявка отменена');break
    case 'confirm':send(pending.a,'Готово',pending.after);break
    case 'claim':case 'reinvest':send({type,code:mine.code},'Комиссия распределена');break
    case 'support':confirmAction('Поддержать '+c.code+'?',esc($('#support').value)+' ЛК · возможна потеря всего взноса.',{type,code:c.code,value:Number($('#support').value)});break
    case 'upgrade':{
      const confirmedLK=tiers[mine.level+1].capital-tier(mine).capital
      confirmAction('Повысить уровень компании?',button.textContent,{type,code:mine.code,confirmedLK})
      break
    }
    case 'fund':confirmAction('Подтвердите взнос',button.textContent+(type==='fund'?' · '+esc($('#deposit').value)+' ЛК':''),{type,code:mine.code,value:Number($('#deposit').value)});break
    case 'close':modal('Закрыть '+mine.code+'?',note('Пакеты инвесторов будут выкуплены, заявки отменены. Вернуть компанию нельзя. Введите код компании для подтверждения.')+'<input id="confirmCode" aria-label="Тикер">'+btn('terminate','Закрыть компанию','danger'));break
    case 'terminate':send({type:'close',code:mine.code,confirm:$('#confirmCode').value},'Компания закрыта');break
    case 'event':send({type,code:$('#target').value,kind:key,roundId:$('#roundId').value.trim()||undefined,value:Number($('#profit').value)},'Событие учтено · курс пересчитан');break
    case 'advance':send({type,steps:Number(key)},'Новое время на бирже');break
    case 'reset':confirmAction('Сбросить рынок?','Все локальные сделки и компании будут заменены исходными примерами.',{type},()=>{id=0;sessionStorage.removeItem('trader');location.hash='market'});break
  }
})
function route(){
  enlarged=false;selected=currentHash().split('/')[1]||selected;side='buy';n=1;showAll=false
  render();$('.stock.current')?.scrollIntoView({block:'nearest',inline:'nearest'});scrollTo(0,0)
}
try{
  let pinch
  const gap=e=>Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY)
  root.addEventListener('touchstart',e=>{
    if(e.touches.length===2&&e.target.closest('.chart'))pinch=gap(e)
  },{passive:true})
  root.addEventListener('touchmove',e=>{
    if(!pinch||e.touches.length!==2)return
    e.preventDefault()
    const factor=gap(e)/pinch
    if(factor>1.3||factor<.75){
      const list=[1,6,24,168,720]
      range=list[Math.max(0,Math.min(4,list.indexOf(range)+(factor>1?-1:1)))]
      pinch=gap(e);render()
    }
  },{passive:false})
  root.addEventListener('touchend',()=>pinch=null)
  root.addEventListener('keydown',e=>{if(enlarged&&e.key==='Escape'){enlarged=false;render()}})
  await request()
  if(bridge){
    if(!root.host.isConnected)return
    root.addEventListener('click',e=>{
      const a=e.target.closest('a')
      if(!a)return
      const href=a.getAttribute('href')
      if(href.startsWith('#')&&!href.startsWith('#/')){e.preventDefault();$('#dialog').close();navigate(href)}
      if(href==='/exchange/balance.html'){e.preventDefault();bridge.table(href)}
      if(href.startsWith('/exchange/table.html?')){e.preventDefault();bridge.table(href)}
    })
  }else addEventListener('hashchange',route)
  route()
  timer=setInterval(async()=>{
    if(busy||document.hidden)return
    const editing=!!($('#message')?.value||$('details[open]:not(.fold)')||pinch||$('#dialog').open||$('#ipo')||$('#kind')?.value==='limit'||$('#kind')?.value==='stop'||['INPUT','SELECT'].includes(root.activeElement?.tagName))
    try{if(await request(null,editing)||(!editing&&tab()==='feed'))render()}catch{notice('Нет связи с биржей')}
  },5000)
}catch(e){
  if(localClub&&!s){
    const main=$('#main')
    main.textContent=e.message
    if(bridge){
      const retry=document.createElement('button')
      retry.textContent='Повторить вход'
      retry.className='primary'
      retry.onclick=bridge.retry
      main.append(document.createElement('br'),retry)
    }
  }else notice(e.message)
}

return ()=>clearInterval(timer)
}
if(document.querySelector('#lab')&&document.querySelector('#person'))await mountMarket(document)
