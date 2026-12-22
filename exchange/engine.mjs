import {titles,policy} from './release/policy.mjs'
import {casinoRound,games,hiCounts} from './casino.mjs'
import {lots,matured,reputation,tiers,step,day,logos,check,tier,owned,qty,sold,unit,quote,dividendContribution,dividendPayoutCap,signals,aggregate,supply,metrics,local,date,amount,funds,positionValue} from './model.mjs'

const names=['Вы','Мира','Тимур','Ника','Лев','Вера','Олег','Анна','Марк','Даша','Павел','Ира']
const eventNames={game:'Игра',achievement:'Достижение',secret:'Секретное достижение',egg:'Пасхалка',quiz:'Победа в викторине',challenge:'Челлендж',leader:'Первое место',broke:'Банкротство',recovery:'Восстановление',returned:'Возвращение',absent:'Два дня без активности'}
export function empty(t=Date.now()){
  return {t:Math.floor(t/step)*step,users:names.map((name,id)=>({id,name,cash:12500000,badges:{},profits:0,div:0,earned:0})),
    list:[],orders:[],news:[],trades:[],ledger:[],burn:0,bank:0,awards:0,seq:0}
}
function move(s,id,delta,reason,code){
  const u=s.users[id]
  check(Number.isSafeInteger(delta)&&u.cash+delta>=0,'Не хватает ЛК')
  if(!delta)return
  u.cash+=delta
  s.ledger.push({id,t:s.t,delta,reason,code,balance:u.cash})
}
function news(s,c,text,category='Новости'){
  s.news.unshift({t:s.t,code:c?.code,text,category})
}
function mark(s,c,reason,volume=0){
  const price=unit(c),prev=c.points.at(-1)?.price??price
  if(Math.abs(price/prev-1)>=.25)for(const u of s.users)
    if(u.id===c.owner||qty(c,u.id)||u.follow?.includes(c.code))alertUser(s,u.id,c,'Курс '+Math.round((price/prev-1)*100)+'% · '+reason)
  for(const u of s.users){
    const w=u.watch?.[c.code]
    if(!w)continue
    const free=sold(c)<tier(c).float
    if(w.above&&price>=w.above&&prev<w.above)alertUser(s,u.id,c,'Выше цели · '+funds(price)+' ЛК')
    if(w.below&&price<=w.below&&prev>w.below)alertUser(s,u.id,c,'Ниже цели · '+funds(price)+' ЛК')
    if(w.drop&&price*100<=w.high*(100-w.drop)){
      alertUser(s,u.id,c,'Просадка от максимума ≥ '+w.drop+'%')
      w.high=price
    }
    w.high=Math.max(price,w.high)
    if(w.stock&&free&&!w.free)alertUser(s,u.id,c,'Акции снова доступны')
    w.free=free
  }
  c.points.push({t:s.t,price,base:c.base,reason,volume,prev})
  for(let i=s.trades.length-1;i>=0;i--){
    const x=s.trades[i]
    if(x.t<s.t-day)break
    if(x.linked||x.code!==c.code||!x.price||x.t>=s.t)continue
    const u=s.users[x.id]
    if(x.side==='sell'&&x.age>=maturity&&price>x.price){
      const diff=(price-x.price)*x.n
      if(diff>(u.missed?.diff||0))u.missed={code:c.code,diff}
    }
    if(x.side==='sell'&&x.age>=maturity&&price<=x.price*.7)u.timed=true
    if(x.side==='buy'&&s.t-x.t>=maturity&&price>=x.price*1.5&&lots(c.book[x.id]).some(l=>l.since===x.t))u.called=true
  }
  if(price>c.peak){c.peak=price;if(price>=prev*1.1)news(s,c,'Исторический максимум · '+funds(price)+' ЛК. Бухгалтерия просит график в рамочку.')}
  if(price<=c.peak*.5)c.drawdown=true
  if(c.drawdown&&price>=c.peak*.9)c.reborn=true
  if(prev&&Math.abs(price/prev-1)>=.35){
    const text=price<prev?'Акции падают. Директор уточняет, можно ли отменить последний раунд.':'Рост ускорился. Бухгалтерия уже выбирает второй калькулятор.'
    news(s,c,text+' '+Math.round((price/prev-1)*100)+'%','Срочно')
  }
  if(price<prev*.7)news(s,c,'Обвал на '+Math.round(100-price/prev*100)+'%. Совет директоров ищет кнопку «Отменить».')
  if(price>=prev*1.3)news(s,c,'Ракета! Курс вырос на '+Math.round(price/prev*100-100)+'%. Просьба пристегнуть портфели.')
}
function text(x,min,max){
  check(typeof x==='string'&&x.trim().length>=min&&x.trim().length<=max&&!/[<>\x00-\x1f]/.test(x),'Проверьте текст компании')
  return x.trim()
}
export function issue(s,id,data){
  check(!owned(s,id),'У вас уже есть компания')
  const code=text(data.code,3,5).toUpperCase()
  check(/^[A-Z]{3,5}$/.test(code)&&!s.list.some(c=>c.code===code),'Нужен свободный тикер из 3–5 латинских букв')
  const level=data.level
  check(Number.isInteger(level)&&tiers[level]&&logos.includes(data.logo)&&/^#[0-9a-f]{6}$/i.test(data.color),'Проверьте уровень и оформление')
  const c={code,owner:id,name:text(data.name,2,34),motto:text(data.motto??'',0,70),about:text(data.about??'',0,140),logo:data.logo,color:data.color,
    level,curve:true,opened:s.t,last:s.t,base:1000,peak:1000,score:0,mode:2,momentum:0,streak:0,stable:0,activity:[],book:{},points:[],events:[],
    capital:tiers[level].capital*100,cash:tiers[level].capital*100,fees:0,div:0,daily:0,income:0,paid:0,upgrades:0,added:0}
  move(s,id,-c.cash,'Открытие',code)
  c.limit=supply(c)
  if(data.pre==='on')c.launch=s.t+12*step
  s.list.push(c)
  mark(s,c,c.launch?'Начало подписки':'Первичное размещение')
  for(const u of s.users)if(u.ipo&&u.id!==id)alertUser(s,u.id,c,'Новая компания · '+code)
  news(s,c,c.name+(c.launch?' · подписка на час · ':' выходит на биржу · ')+tier(c).name+' · '+tier(c).float+' акций по стартовому курсу 10 ЛК','IPO')
  return c
}
const maturity=6*step
const mature=(s,p)=>p?.n>0&&s.t-p.since>=maturity
function alertUser(s,id,c,message){
  const u=s.users[id]
  u.alerts=[{t:s.t,code:c.code,message},...(u.alerts||[])].slice(0,60)
}
// Walk the full ownership graph, including the edge being sold.
export function linked(s,c,id){
  const seen=new Set(),queue=[id]
  while(queue.length){
    const owner=queue.pop()
    if(owner===c.owner)return true
    if(seen.has(owner))continue
    seen.add(owner)
    const other=owned(s,owner)
    if(other)for(const [key,p] of Object.entries(other.book))if(p.n)queue.push(+key)
  }
  return false
}
function release(s,c,id,p){
  if(!p.pending)return
  const reciprocal=p.linked||linked(s,c,id)
  const key=date(s.t)+'/'+id
  c.cuts??={}
  const cut=reciprocal?0:Math.min(p.pending,Math.max(0,Math.floor(c.capital/100)-(c.cuts[key]||0)))
  c.cuts[key]=(c.cuts[key]||0)+cut
  c.fees+=cut;s.burn+=p.pending-cut;p.pending=0
}
function rescue(s,c){
  if(c.cash>=c.capital*.1)delete c.rescue
  else if(!c.rescue){
    c.rescue=s.t+day
    news(s,c,'Санация на 24 часа. Акционеры могут помочь пополнить резерв.')
  }
}
function match(s,id,c,side,n){
  check(c&&!c.closed,'Компания закрыта')
  check(!c.launch,'Ожидает открытия торгов')
  check(c.owner!==id,'Торговля собственными акциями запрещена')
  check(!c.rescue||side==='sell','Санация. Покупки приостановлены')
  if(side==='sell')check(qty(c,id)>=n,'Недостаточно акций в портфеле')
  const q=quote(c,side,n,id)
  check(q.net>0,'Сумма меньше комиссии')
  if(side==='buy')check(s.users[id].cash>=q.net,'Не хватает ЛК')
  return q
}
export function trade(s,id,c,side,n,expected,orderId=null){
  const q=match(s,id,c,side,n)
  check(q.net===expected,'Цена изменилась. Проверьте сумму ещё раз')
  const buy=side==='buy', u=s.users[id]
  const pos=c.book[id]??={n:0,cost:0}
  pos.lots??=lots(pos)
  delete pos.pending
  let circular=linked(s,c,id)
  let basis=0,age=0,eligible=0
  if(!buy){
    let left=n
    while(left){
      const lot=pos.lots[0],take=Math.min(left,lot.n)
      const part=Math.round(lot.cost*take/lot.n)
      const lost=Math.ceil((lot.pending||0)*take/lot.n)
      circular||=!!lot.linked
      age=s.t-lot.since
      if(age>=maturity&&!circular&&!lot.linked)eligible+=take
      else if(circular||lot.linked)lot.linked=true
      basis+=part;lot.cost-=part;lot.n-=take;left-=take
      lot.pending=(lot.pending||0)-lost;s.burn+=lost
      if(!lot.n)pos.lots.shift()
    }
  }
  if(!buy){
    check(q.basis===basis,'Ошибка расчёта себестоимости')
    pos.loss=q.carry
    // Put the owner's participation back into collateral, never pay a circular bonus.
    c.cash+=q.participation
    c.participation=(c.participation||0)+q.participation
  }
  const profit=buy?0:q.net-basis
  const was=unit(c)
  move(s,id,buy?-q.net:q.net,buy?'Покупка':'Продажа',c.code)
  if(buy)pos.lots.push({n,cost:q.net,since:s.t,linked:circular,auto:!!orderId,
    low:was===Math.min(...s.list.filter(x=>!x.closed&&!x.launch).map(x=>unit(x)))})
  pos.since=pos.lots[0]?.since
  pos.n+=buy?n:-n
  pos.cost+=buy?q.net:-basis
  c.cash+=buy?q.gross:-q.gross
  // Commission never comes out of existing collateral. Fractional kopecks round down.
  const ownerCut=Math.floor(q.gross*tier(c).owner/10000)
  const pool=dividendContribution(q.fee,ownerCut)
  if(buy)pos.lots.at(-1).pending=ownerCut
  else{
    const earned=Math.floor(ownerCut*eligible/n)
    release(s,c,id,{pending:earned})
    s.burn+=ownerCut-earned
  }
  c.flow??={}
  const rows=(c.flow[id]?.rows||[]).filter(x=>x.t>s.t-day)
  if(!circular)rows.push({t:s.t,n:buy?n:-n})
  c.flow[id]={t:s.t,rows}
  if(circular)for(const firm of s.list)if(!firm.closed){
    for(const [key,p] of Object.entries(firm.book))if(p.n&&linked(s,firm,+key)){
      for(const l of lots(p))if(l.pending)l.linked=true
      if(firm.flow)delete firm.flow[key]
    }
  }
  c.div+=pool
  c.cash+=q.fee-ownerCut-pool
  u.profits+=profit
  const tx={linked:circular,price:unit(c),point:c.points.length,id,t:s.t,code:c.code,side,n,profit,age,basis,orderId,...q}
  s.trades.push(tx)
  mark(s,c,(buy?'Покупка':'Продажа')+' · '+n+' шт. по средней цене '+funds(Math.round(q.gross/n)),q.gross)
  if(n>=tier(c).float*.2)news(s,c,'Крупная сделка · '+n+' акций на '+funds(q.gross)+' ЛК','Торги')
  if(n>=tier(c).float*.2)for(const v of s.users)if(v.id!==id&&(v.follow?.includes(c.code)||v.id===c.owner||qty(c,v.id)))
    alertUser(s,v.id,c,'Крупная '+(buy?'покупка':'продажа')+' · '+n+' шт.')
  if(buy&&sold(c)===tier(c).float)pos.lots.at(-1).last=true
  if(!buy)rescue(s,c)
  return tx
}
function place(s,id,c,a){
  check(c.owner!==id&&!c.closed,'Эта компания недоступна')
  check(['buy','sell','stop'].includes(a.side),'Неизвестный тип заявки')
  amount(a.n,tier(c).float);amount(a.price,tier(c).ceiling*100)
  if(a.side!=='buy')check(qty(c,id)>=a.n,'Не хватает акций')
  check(s.orders.filter(o=>o.id===id&&!o.status).length<20,'Лимит в 20 активных заявок')
  s.orders.push({key:++s.seq,id,code:c.code,t:s.t,side:a.side,n:a.n,price:a.price,expires:s.t+day*7})
}
export function orders(s){
  // A later fill can cross an earlier limit. Restart at the oldest open order.
  let filled
  do{
    filled=false
    for(const o of s.orders){
      if(o.status)continue
      if(execute(s,o)){filled=true;break}
    }
  }while(filled)
}
function execute(s,o){
    const c=s.list.find(x=>x.code===o.code)
    if(c.closed||s.t>=o.expires){o.status=c.closed?'Компания закрыта':'Истекла';return}
    const side=o.side==='buy'?'buy':'sell'
    if(o.side==='stop'&&unit(c)<=o.price)o.triggered=true
    try {
      const q=match(s,o.id,c,side,o.n)
      if(o.side==='stop'?!o.triggered:side==='buy'?q.last>o.price:q.last<o.price){o.wait='';return}
      trade(s,o.id,c,side,o.n,q.net,o.key)
      o.status='Исполнена';o.filled=s.t;o.total=q.net
      alertUser(s,o.id,c,(side==='buy'?'Куплено':'Продано')+' по заявке · '+o.n+' шт. · '+funds(q.net)+' ЛК')
      return true
    } catch(e){o.wait=e.message}
}
// Fixed local endowment, separate from the forecast treasury and share collateral.
export const clubCapital=15000000
export const clubBalance=s=>s.club?clubCapital+(s.bonusTop||0)-(s.bonusSpent||0):0
export const premiumBudget=s=>s.release?Math.min(clubBalance(s),s.allowance??1500000):clubBalance(s)
export function clubPreview(s){
  if(!s.club)return []
  const claims=[]
  for(const c of s.list){
    if(c.closed||c.rescue||c.daily<=0||c.firstGame==null)continue
    const weights=s.users.map(u=>u.id===c.owner||linked(s,c,u.id)?0:
      lots(c.book[u.id]).reduce((n,l)=>n+(!l.linked&&l.since<=c.firstGame-6*step?l.n:0),0))
    const total=Math.max(3,weights.reduce((a,b)=>a+b,0))
    for(const u of s.users){
      const owner=c.owner===u.id
      const amount=owner?40*c.daily:Math.floor(60*c.daily*weights[u.id]/total)
      if(amount)claims.push({code:c.code,id:u.id,owner,amount})
    }
  }
  // Allocate remaining hundredths by fractional remainder, never by role.
  function cap(rows,budget){
    const total=rows.reduce((n,x)=>n+x.amount,0)
    if(total<=budget)return
    let left=budget
    const order=rows.map(x=>{
      const exact=x.amount*budget/total
      x.amount=Math.floor(exact)
      left-=x.amount
      return {x,frac:exact-x.amount}
    }).sort((a,b)=>b.frac-a.frac)
    for(let i=0;i<left;i++)order[i].x.amount++
  }
  for(const u of s.users)cap(claims.filter(x=>x.id===u.id),1000000)
  cap(claims,premiumBudget(s))
  return claims.filter(x=>x.amount)
}
function payClub(s,period){
  const claims=clubPreview(s)
  if(s.release){
    const paid=claims.reduce((n,x)=>n+x.amount,0)
    const carry=premiumBudget(s)-paid
    s.allowance=Math.min(1500000,carry+Math.floor((clubBalance(s)-paid-carry)/400))
  }
  for(const c of s.list)delete c.firstGame
  for(const {code,id,owner,amount} of claims){
    const c=s.list.find(x=>x.code===code),u=s.users[id]
    const reason=owner?'Премия директора':'Дополнительные дивиденды'
    move(s,id,amount,reason,code)
    if(owner){u.directorBonus=(u.directorBonus||0)+amount}
    else {u.div+=amount;c.paid+=amount}
    s.bonusSpent=(s.bonusSpent||0)+amount
    u.clubPaid=(u.clubPaid||0)+amount
    if(u.clubDay!==period){u.clubDay=period;u.clubLast=0}
    u.clubLast+=amount
    u.clubBest=Math.max(u.clubBest||0,u.clubLast)
    alertUser(s,id,c,reason+' за '+period+' · +'+funds(amount)+' ЛК')
  }
}
function dividends(s,c){
  c.days=[...(c.days||[]),{t:s.t,net:c.daily}].slice(-30)
  c.stable=c.daily>0?c.stable+1:0
  const pool=dividendPayoutCap(c.div,c.daily) // Up to 15% of positive daily game profits, in cents
  c.daily=0
  const weights=c.weights||{}
  c.weights={}
  const total=Math.max(day/step,Object.values(weights).reduce((a,b)=>a+b,0))
  let paid=0
  for(const u of s.users){
    const pay=Math.floor(pool*(weights[u.id]||0)/total)
    if(!pay)continue
    move(s,u.id,pay,'Дивиденды',c.code)
    paid+=pay;u.div+=pay;alertUser(s,u.id,c,'Дивиденды · '+funds(pay)+' ЛК')
  }
  c.div-=paid;c.paid+=paid;c.days.at(-1).paid=paid
  if(paid)news(s,c,'Акционерам начислено '+funds(paid)+' ЛК дивидендов','Дивиденды')
}
function close(s,c){
  for(const u of s.users)if(c.pool?.[u.id]?.balance)exitPool(s,c,u.id)
  dividends(s,c)
  // Pro rata division of the full marginal ladder, with leftovers assigned deterministically.
  const total=sold(c), gross=total?quote(c,'sell',total).gross:0
  let left=gross, shares=total
  for(const u of s.users){
    const p=c.book[u.id]
    if(!p?.n)continue
    const pay=Math.floor(left*p.n/shares)
    move(s,u.id,pay,'Закрытие компании',c.code)
    u.profits+=pay-p.cost;left-=pay;shares-=p.n
    s.trades.push({id:u.id,t:s.t,code:c.code,side:'close',gross:pay,net:pay,n:p.n,basis:p.cost,profit:pay-p.cost,age:s.t-p.since})
    for(const l of lots(p))s.burn+=l.pending||0
    p.lots=[];p.pending=0
    p.n=0;p.cost=0
  }
  c.cash-=gross
  let debt=Object.values(c.support||{}).reduce((a,b)=>a+b,0)
  for(const [id,v] of Object.entries(c.support||{})){
    const refund=Math.floor(Math.min(debt,c.cash)*v/debt)
    move(s,+id,refund,'Возврат помощи',c.code)
    c.cash-=refund;debt-=v
  }
  move(s,c.owner,c.cash+c.fees,'Расчёт с владельцем',c.code)
  s.burn+=c.div;c.div=0;c.cash=0;c.fees=0;c.closed=s.t
  news(s,c,'Компания закрыта. Расчёты с акционерами завершены.','Закрытие')
}
export function obligations(c){
  return (sold(c)?quote(c,'sell',sold(c)).gross:0)+Object.values(c.support||{}).reduce((a,b)=>a+b,0)
}
export function tenderPrice(c){
  return c.tender?Math.min(c.tender.max,unit(c)):0
}
export function expansions(c){
  const base=tiers[c.level].float,extra=c.extra||0,remaining=9*base-extra
  const options=[...new Set([base/5,base,base*5,remaining])]
  return options.filter(n=>n>0&&n<=remaining).map(n=>({
    n,cost:Math.ceil(c.capital*n*(base+extra)/(2*base*base))
  }))
}
function management(s,id,c,a){
  check(c.owner===id,'Требуются права владельца')
  if(a.type==='close'){
    check(!c.table&&!c.native,'Завершите игровой раунд')
    check(a.confirm===c.code,'Для подтверждения введите тикер')
    close(s,c);return
  }
  if(a.type==='brand'){
    check(logos.includes(a.logo)&&/^#[0-9a-f]{6}$/i.test(a.color),'Проверьте оформление')
    c.logo=a.logo;c.color=a.color;c.motto=text(a.motto,0,70)
    news(s,c,'Компания обновила фирменный стиль.','Эмитент')
    return
  }
  if(a.type==='post'){
    check(!c.post||s.t-c.post.t>=12*step,'Можно публиковать раз в час')
    c.post={t:s.t,text:text(a.message,3,200)}
    news(s,c,c.post.text,'Обращение директора')
    for(const v of s.users)if(qty(c,v.id)||v.follow?.includes(c.code))alertUser(s,v.id,c,c.post.text)
    return
  }
  if(['expand','bonus','tender'].includes(a.type))check(!c.rescue&&!c.launch,'Дождитесь открытия торгов')
  if(a.type==='expand'){
    const size=tier(c).float
    const option=expansions(c).find(x=>x.n===(a.shares??tiers[c.level].float/5))
    check(option,'Объём выпуска недоступен')
    const {n,cost}=option
    check(a.cost===cost||(!c.extra&&sold(c)>=size*.6&&a.shares===undefined&&a.cost===undefined),'Проверьте стоимость выпуска')
    move(s,id,-cost,'Дополнительный выпуск',c.code)
    c.added+=cost;c.cash+=cost;c.extra=(c.extra||0)+n
    if(!c.curve){
      c.ladder??=Array.from({length:size+1},(_,k)=>1+.2*k/size)
      for(let k=1;k<=n;k++)c.ladder.push(c.ladder[size]+.0008*k)
    }
    news(s,c,'На рынок поступило ещё '+n+' акций.','Допэмиссия')
    return
  }
  if(a.type==='bonus'){
    check(typeof a.value==='number','Проверьте сумму')
    const sum=Math.round(a.value*100)
    check(sum>0&&sum<=1e11&&sum/100===a.value,'Введите сумму от 0,01 ЛК с точностью до сотых')
    const personal=a.source==='wallet'
    check(personal||a.source===undefined||a.source==='fees','Неизвестный источник выплаты')
    if(!personal)check(sum<=c.fees,'Не хватает накопленной комиссии')
    const weights=s.users.map(u=>personal?qty(c,u.id):linked(s,c,u.id)?0:matured(s,c.book[u.id]))
    let left=sum,n=weights.reduce((a,b)=>a+b,0)
    check(n,personal?'Пока нет акционеров':'Нет независимых акционеров со стажем от 30 минут')
    let recipients=weights.filter(Boolean).length
    if(personal)check(sum>=recipients,'Для выплаты всем нужно минимум '+funds(recipients)+' ЛК')
    if(personal)move(s,id,-sum,'Выплата спецдивидендов',c.code)
    else c.fees-=sum
    weights.forEach((v,i)=>{
      if(!v)return
      recipients--
      const proportional=Math.floor(left*v/n)
      const pay=personal?Math.max(1,Math.min(left-recipients,proportional)):proportional
      if(!pay){n-=v;return}
      move(s,i,pay,'Спецдивиденды',c.code)
      s.users[i].div+=pay;left-=pay;n-=v
      alertUser(s,i,c,'Спецдивиденды · '+funds(pay)+' ЛК')
      s.users[i].alerts[0].dividend={pay,shares:v,personal,number:s.ledger.length}
    })
    c.paid+=sum;c.bonus=(c.bonus||0)+sum
    news(s,c,'Директор распределил '+funds(sum)+(personal?' ЛК из личного кошелька.':' ЛК из комиссии.'),'Дивиденды')
    return
  }
  if(a.type==='tender'){
    check(!c.tender&&(!c.lastTender||s.t-c.lastTender>=day),'Одно предложение в сутки')
    const n=amount(a.n,Math.min(sold(c),Math.floor(tier(c).float*.1)))
    check(c.cash-obligations(c)>=c.capital*.2+n*unit(c),'Слишком мало свободного резерва')
    c.tender={n,max:unit(c),until:s.t+12*step};c.lastTender=s.t
    news(s,c,'Часовой выкуп без комиссии · до '+n+' акций.','Выкуп')
    return
  }
  if(a.type==='upgrade'){
    check(c.level<3,'Уже максимальный уровень')
    const cost=(tiers[c.level+1].capital-tier(c).capital)*100
    move(s,id,-cost,'Повышение уровня',c.code)
    if(!c.curve){
      const old=tier(c).float
      c.ladder??=Array.from({length:old+1},(_,k)=>1+.2*k/old)
      const size=tiers[c.level+1].float+(c.extra||0)
      for(let k=old+1;k<=size;k++)c.ladder.push(c.ladder[old]+.0008*(k-old))
    }
    c.capital+=cost;c.cash+=cost;c.level++;c.upgrades++
    news(s,c,'Компания перешла на уровень «'+tier(c).name+'»')
  }else if(a.type==='fund'){
    const n=amount(a.value)*100
    move(s,id,-n,'Докапитализация',c.code);c.cash+=n;c.added+=n
  }else if(['claim','reinvest'].includes(a.type)){
    check(c.fees>0,'Ещё нет доступной комиссии')
    if(a.type==='claim'){move(s,id,c.fees,'Доход владельца',c.code);s.users[id].earned+=c.fees}
    else {c.cash+=c.fees;c.reinvested=true}
    c.income+=c.fees;c.fees=0
  }else throw Error('Неизвестная команда')
  rescue(s,c)
  mark(s,c,{upgrade:'Повышение уровня',fund:'Докапитализация',claim:'Вывод комиссии',reinvest:'Реинвестиция'}[a.type])
}

function clearPeriod(s,c){
  if(c.tender&&(s.t>=c.tender.until||c.rescue))delete c.tender
  if(c.launch){
    if(s.t<c.launch)return
    delete c.launch
    mark(s,c,'Старт торгов')
    news(s,c,'Подписка завершена. Торги открыты.','IPO')
  }
  if(c.rescue&&s.t>=c.rescue&&!c.native){close(s,c);return}
  if(!c.asleep&&s.t-c.last>=day*2){c.events.push({kind:'absent'});c.asleep=true}
  if(!c.events.length)return
  if(c.window?.t!==s.t){
    const {score,momentum,streak,activity}=c
    c.window={t:s.t,start:{score,momentum,streak,activity,flow:structuredClone(c.flow||{}),book:Object.fromEntries(Object.entries(c.book).map(([id,p])=>[id,{n:p.n}]))},rows:[]}
  }
  c.window.rows.push(...c.events)
  const b=aggregate(c.window.rows)
  // Multiple events in the same interval replace its net result.
  if(c.oddsTape?.at(-1)?.t===s.t)c.oddsTape.pop()
  if(b.net)c.oddsTape=[...(c.oddsTape||[]),{t:s.t,net:b.net}].slice(-48)
  Object.assign(c,signals({...c,...c.window.start},b,s.t))
  c.limit=supply(c)
  c.daily+=aggregate(c.events.filter(e=>!e.pooled)).net
  const labels=Object.keys(eventNames).filter(k=>b[k]).map(k=>eventNames[k]+(b[k]>1?' ×'+b[k]:''))
  if(c.window.rows.some(e=>e.kind==='game')) labels.unshift('Игры за 5 мин · '+(b.net>0?'+':'')+b.net+' ЛК')
  if(c.pressure)labels.push('Спрос или распродажа')
  if(c.heat)labels.push('Перегрев')
  if(c.limit<c.base)labels.push('Ограничение резерва')
  mark(s,c,labels.join(' · '))
  c.events=[]
  rescue(s,c)
}
export function weekly(s){
  const since=s.t-7*day
  const movers=s.list.filter(c=>!c.closed).map(c=>({code:c.code,change:unit(c)/(c.points.findLast(x=>x.t<=since)?.price??1000)-1})).sort((a,b)=>b.change-a.change)
  const deals=s.trades.filter(x=>x.t>since)
  const ranks=s.users.map(u=>{
    const exits=deals.filter(x=>x.id===u.id&&x.side!=='buy'&&x.age>=maturity&&!x.linked)
    const basis=exits.reduce((n,x)=>n+x.basis,0)
    const net=exits.reduce((n,x)=>n+x.profit,0)
    return {name:u.name,net,roi:basis?net/basis:0,basis}
  }).filter(x=>x.basis).sort((a,b)=>b.net-a.net)
  const biggest=deals.filter(x=>x.side==='sell'&&x.age>=maturity&&!x.linked).sort((a,b)=>b.gross-a.gross)[0]
  const loyal=s.list.flatMap(c=>s.users.filter(u=>mature(s,c.book[u.id])).map(u=>({name:u.name,code:c.code,since:c.book[u.id].since}))).sort((a,b)=>a.since-b.since)[0]
  const directors=s.list.filter(c=>!c.closed&&!c.launch&&s.t-c.opened>=day).map(c=>{
    const holders=Object.values(c.book).filter(p=>mature(s,p)).length
    return {code:c.code,name:s.users[c.owner].name,score:reputation(c,s.t).week.wins*10+holders*3+(c.days||[]).filter(x=>x.t>since&&x.paid).length}
  }).sort((a,b)=>b.score-a.score)
  return {directors,movers,ranks,byReturn:[...ranks].sort((a,b)=>b.roi-a.roi),biggest,loyal}
}
export function settlePending(s){
  for(const c of s.list)if(!c.closed&&c.events.length)clearPeriod(s,c)
  orders(s)
  assertSolvent(s)
}
export function portfolioStats(s,id){
  const u=s.users[id]
  let value=0,cost=0
  for(const c of s.list)if(qty(c,id)){
    value+=positionValue(c,id);cost+=c.book[id].cost
  }
  const trades=s.trades.filter(x=>x.id===id)
  const spent=trades.reduce((a,x)=>a+(x.side==='buy'?x.net:0),0)
  const pnl=u.profits+u.div+value-cost
  return {value,cost,pnl,spent,roi:spent?pnl/spent:0}
}
function record(s){
  for(const u of s.users){
    let value=0,cost=0
    for(const c of s.list)if(qty(c,u.id)){value+=positionValue(c,u.id);cost+=c.book[u.id].cost}
    const pnl=value-cost+u.profits+u.div
    u.history??=[]
    u.history.push({t:s.t,value,pnl})
    if(u.history.length>24*31)u.history.shift()
  }
}
export const playing=(c,t)=>!c.closed&&!c.launch&&c.playUntil>t
function play(s,c){
  if(!playing(c,s.t)){
    const message='Владелец начал игру'
    news(s,c,message,'В игре')
    for(const u of s.users)if(u.follow?.includes(c.code)&&u.id!==c.owner)alertUser(s,u.id,c,message)
  }
  c.playUntil=s.t+3*step
}
// Independent test treasury. Only its change enters the original ledger equation.
export const atBound=c=>c.base<=50||c.base>=tier(c).ceiling*100
export const soloCapital=100000*100
const soloFee=stake=>stake/40
export const stakes=[10,50,100,250], horizons=[15,30,60]
// Odds are integer hundredths. A persisted older ticket without odds keeps 1.90.
export const prize=(stake,solo=false,odds=190)=>stake*(solo?odds:195)/100
export const exposure=(stake,odds=190)=>prize(stake,true,odds)+soloFee(stake)-stake
export const available=s=>soloCapital+(s.soloNet??0)-(s.forecasts||[]).reduce((a,d)=>a+(d.solo?exposure(d.stake,d.odds):0),0)
export function bankStatus(s){
  const balance=soloCapital+(s.soloNet||0),free=available(s)
  const limit=balance>=soloCapital*.9?250:balance>=soloCapital*.8?100:balance>=soloCapital*.7?50:10
  const week=(s.treasury?.history||[]).filter(x=>x.t>s.t-day*7)
  return {balance,free,reserved:balance-free,limit:Math.min(limit,s.adminLimit??250,s.club?100:250),cap:Math.floor(free/(s.club?100:20)),
    weekNet:week.reduce((a,x)=>a+x.net,0),weekCount:week.reduce((a,x)=>a+x.count,0)}
}
export function soloQuote(s,c,direction,id){
  const bank=bankStatus(s)
  let used=0,side=0
  for(const d of s.forecasts||[])if(d.solo&&d.code===c.code){
    used+=exposure(d.stake,d.odds)
    if(d.players[direction]!=null)side+=d.stake
  }
  // Estimate the direction using only completed intervals. Position on the
  // log-price scale offsets continuation when the quote is far from its start.
  const tape=c.oddsTape||[], n=tape.length
  let repeats=0,signs=0,level=0
  for(let i=0;i<n;i++){
    const v=tape[i].net
    signs+=Math.sign(v)
    level+=Math.tanh(v/210)
    if(i&&v*tape[i-1].net>0)repeats++
  }
  // Estimate persistence beyond the repeat rate expected from the win/loss mix.
  // Pseudocounts moderate the first few observations for a new company.
  const persistence=Math.max(0,Math.min(.25,(repeats+7)/(n+11)-.5-.5*(signs/(n+4))**2))
  const bias=1.17*persistence*Math.tanh(c.streak/2)+.37*level/(n+8)-.05*c.score+.04*c.momentum
  const edge=(direction==='up'?1:-1)*Math.max(-.25,Math.min(.25,bias))
  const pressure=Math.min(.14,side/Math.max(1,Math.min(bank.cap,soloCapital/20))*.22)
  const margin=Math.min(.065,Math.max(0,-edge)*.6)
  const odds=Math.max(135,Math.min(350,Math.round((95-100*margin)/(.5+edge)*(1-pressure))))
  const recent=(s.users[id]?.risk?.[c.owner]?.settled||[]).filter(x=>x.t>s.t-30*day)
  const remaining=150000-recent.reduce((n,x)=>n+x.net,0)
  const restricted=(s.users[id]?.risk?.[c.owner]?.until||0)>s.t
  const reserve=(days,amount)=>amount+(s.clubRisk||[]).reduce((a,x)=>a+(x.t>s.t-days*day?x.net:0),0)
  const budget=s.club?Math.min(reserve(30,200000),reserve(90,350000))-bank.reserved:Infinity
  const limit=stakes.findLast(v=>exposure(v*100,odds)<=budget&&prize(v*100,true,odds)-v*100<=remaining&&(!restricted||v<=10)&&v<=bank.limit&&used+exposure(v*100,odds)<=bank.cap)||0
  return {odds,limit,restricted,budget,used,cap:bank.cap,pressure,bias}
}
function accountForecast(s,c,d,paid,fee){
  const net=d.stake-fee-paid
  if(s.club)s.clubRisk=[...(s.clubRisk||[]).filter(x=>x.t>s.t-90*day),{t:s.t,net}]
  const book=s.treasury??={history:[],leaders:[],volume:0,fees:0,paid:0,opening:s.soloNet||0}
  s.soloNet=(s.soloNet||0)+net
  book.volume+=d.stake;book.fees+=fee;book.paid+=paid
  if(book.history.at(-1)?.t!==s.t){
    while(book.history.length&&book.history[0].t<=s.t-7*day)book.history.shift()
    book.history.push({t:s.t,net:0,count:0})
  }
  const bucket=book.history.at(-1)
  bucket.net+=net;bucket.count++
  if(paid){
    book.leaders.push({id:participants(d)[0],code:c.code,t:s.t,odds:d.odds??190,profit:paid-d.stake,paid})
    book.leaders.sort((a,b)=>b.profit-a.profit||b.t-a.t)
    book.leaders.length=Math.min(10,book.leaders.length)
  }
}
const participants=d=>Object.values(d.players)
function enterForecast(s,c,id,a){
  check(c&&!c.launch&&!c.rescue,'Прогнозы временно закрыты')
  check(!c.table&&!c.native,'Дождитесь конца игрового раунда')
  check(!c.pool?.[id]?.balance,'Сначала заберите игровой капитал')
  check(c.owner!==id&&!linked(s,c,id),'Владелец и связанные компании не участвуют')
  const solo=a.mode!=='pair'&&a.match==null
  check(!s.duo||solo,'Вдвоём доступны прогнозы против банка')
  check(a.mode==null||['pair','solo'].includes(a.mode),'Неверный режим')
  check(stakes.includes(a.stake)&&(horizons.includes(a.minutes)||solo&&a.minutes===1440||s.club&&[10080,30240].includes(a.minutes)||solo&&s.duo&&a.minutes===10080)&&['up','down'].includes(a.direction),'Проверьте параметры прогноза')
  s.forecasts??=[]
  const mine=s.forecasts.filter(d=>participants(d).includes(id))
  check(mine.length<3&&!mine.some(d=>d.code===c.code),'Один прогноз на компанию, до трёх одновременно')
  const stake=a.stake*100
  if(solo){
    check(!atBound(c),'Базовый курс на пределе. Дождитесь движения.')
    const {odds,limit}=soloQuote(s,c,a.direction,id)
    check(a.odds==null||a.odds===odds,'Коэффициент изменился. Проверьте выплату.')
    check(a.stake<=limit,'Лимит банка для этого направления — '+limit+' ЛК')
    move(s,id,-stake,'Одиночный прогноз',c.code)
    s.forecasts.push({key:++s.seq,solo:true,odds,code:c.code,players:{[a.direction]:id},stake,minutes:a.minutes,
      created:s.t,start:s.t,open:c.base,end:s.t+a.minutes*60000})
    return
  }
  const opposite=a.direction==='up'?'down':'up'
  const other=s.forecasts.find(d=>(a.match==null||d.key===a.match)&&!d.start&&d.code===c.code&&d.stake===stake&&d.minutes===a.minutes&&d.players[opposite]!=null)
  if(a.match!=null)check(other&&a.match===other.key,'Эту ставку уже приняли или отменили')
  move(s,id,-stake,'Ставка на курс',c.code)
  if(other){
    other.players[a.direction]=id
    other.start=s.t+step
    other.end=other.start+a.minutes*60000
    for(const who of participants(other))alertUser(s,who,c,'Соперник найден · старт '+local(other.start))
  }else{
    s.forecasts.push({key:++s.seq,code:c.code,players:{[a.direction]:id},stake,minutes:a.minutes,created:s.t,expires:s.t+(s.club?day:3*step)})
  }
}
function finishForecast(s,c,d,reason){
  const final=c.base
  const direction=reason||final===d.open?null:final>d.open?'up':'down'
  const winner=direction?d.players[direction]:null
  const payout=prize(d.stake,d.solo,d.odds)
  if(direction){
    const fee=d.solo?soloFee(d.stake):d.stake*2-payout
    if(d.solo)accountForecast(s,c,d,winner==null?0:payout,fee)
    c.fees+=fee
    c.forecastFees=(c.forecastFees||0)+fee
  }
  for(const who of participants(d)){
    const u=s.users[who],won=who===winner
    const paid=!direction?d.stake:won?payout:0
    const result=reason||(!direction?'Без изменения':won?'Угадали':'Не угадали')
    move(s,who,paid,direction?'Выплата за прогноз':'Возврат ставки',c.code)
    u.forecastNet=(u.forecastNet||0)+paid-d.stake
    if(direction){
      u.attempts=(u.attempts||0)+1
      u.correct=(u.correct||0)+Number(won)
    }
    const item={odds:d.solo?(d.odds??190):195,solo:!!d.solo,t:s.t,code:c.code,key:d.key,minutes:d.minutes,up:d.players.up===who,stake:d.stake,paid,open:d.open,final,result}
    if(direction){
      u.run=won?(u.run||0)+1:0
      u.bestRun=Math.max(u.bestRun||0,u.run)
      if(won&&(!u.bestBet||paid-d.stake>u.bestBet.paid-u.bestBet.stake))u.bestBet=item
      if(d.solo){
        u.risk??={}
        const r=u.risk[c.owner]??={wins:[]}
        r.settled=[...(r.settled||[]).filter(x=>x.t>s.t-30*day),{t:s.t,net:paid-d.stake}]
        r.wins=won?[...r.wins.filter(t=>t>s.t-7*day),s.t].slice(-5):[]
        const sample=r.settled.slice(-12)
        const pattern=sample.length===12&&sample.filter(x=>x.net>0).length>=10
        if(pattern&&!(r.review>s.t)){
          r.review=s.t+30*day
          r.until=r.review
          alertUser(s,who,c,'10 или более точных из 12 · лимит 10 ЛК до '+local(r.until))
          s.flags=[{id:who,t:s.t,code:c.code},...(s.flags||[])].slice(0,50)
        }else if(r.wins.length===5&&!(r.until>s.t)){
          r.until=s.t+7*day
          alertUser(s,who,c,'5 точных прогнозов подряд за неделю · лимит 10 ЛК до '+local(r.until))
          s.flags=[{id:who,t:s.t,code:c.code},...(s.flags||[])].slice(0,50)
        }
      }
    }
    u.guesses=[item,...(u.guesses||[])].slice(0,40)
    alertUser(s,who,c,result+' · '+(paid?'зачислено '+funds(paid):'потеря '+funds(d.stake))+' ЛК')
  }
  s.forecasts.splice(s.forecasts.indexOf(d),1)
}
function processForecasts(s,tick=false){
  if(!s.forecasts?.length)return
  for(const d of [...s.forecasts]){
    const c=s.list.find(x=>x.code===d.code)
    if(c.closed||c.rescue||participants(d).some(id=>linked(s,c,id)))finishForecast(s,c,d,'Торги недоступны')
    else if(!d.start&&s.t>=d.expires)finishForecast(s,c,d,'Нет соперника')
    else if(d.minutes>=10080){
      if(tick&&d.roundAt!=null&&s.t>d.roundAt)finishForecast(s,c,d)
      else if(s.t>=d.end)finishForecast(s,c,d,'Нет раунда за срок прогноза')
    }
    else if(c.asleep&&d.start&&d.start<c.last+2*day)finishForecast(s,c,d,'Пауза владельца')
    else if(d.solo&&tick&&d.minutes===1440&&c.base!==d.open)finishForecast(s,c,d)
    else if(!d.solo&&d.start&&s.t>=d.start&&d.open==null&&atBound(c))finishForecast(s,c,d,'Курс на пределе')
    else if(d.start&&s.t>=d.end)finishForecast(s,c,d)
    else if(d.start&&s.t>=d.start&&d.open==null)d.open=c.base
  }
}

export function advance(s,target){
  while(s.t+step<=target){
    const old=date(s.t)
    for(const c of s.list)if(!c.closed){
      c.weights??={}
      for(const [id,p] of Object.entries(c.book))if(p.n)c.weights[id]=(c.weights[id]||0)+p.n
    }
    s.t+=step
    for(const c of s.list)if(c.table?.until<=s.t)finishIdle(s,c)
    for(const c of s.list)if(!c.closed)for(const [id,p] of Object.entries(c.book)){
      if(p.n&&p.lots){
        for(const l of p.lots)if(l.pending&&s.t-l.since>=maturity)release(s,c,+id,l)
      }else if(mature(s,p))release(s,c,+id,p)
    }
    for(const c of s.list)if(!c.closed)clearPeriod(s,c)
    if(date(s.t)!==old){
      if(s.release){
        const house=s.bank+(s.bonusTop||0)+(s.protectionTop||0)
        const extra=Math.floor(Math.max(0,house-(s.peakHouse||0))/10)
        s.peakHouse=Math.max(s.peakHouse||0,house)
        s.bonusTop=(s.bonusTop||0)+extra*2
        s.protectionTop=(s.protectionTop||0)+extra
        s.bank-=extra*3
      }
      if(s.club)payClub(s,old)
      for(const c of s.list)if(!c.closed)dividends(s,c)
    }
    orders(s)
    processForecasts(s,true)
    if(s.t%3600000===0)record(s)
    if(local(s.t).endsWith('18:00')&&new Date(date(s.t)).getUTCDay()===5){
      const w=weekly(s)
      if(w.directors[0]?.score){
        const winner=s.list.find(c=>c.code===w.directors[0].code)
        winner.wins=(winner.wins||0)+1
        news(s,winner,'Директор недели · '+w.directors[0].name,'Итоги недели')
      }
      if(w.movers.length)news(s,null,'Лидер '+w.movers[0].code+' · внизу '+w.movers.at(-1).code+
        (w.ranks.length?' · лучший результат '+w.ranks[0].name+' · худший '+w.ranks.at(-1).name:'')+
        (w.biggest?' · сделка '+funds(w.biggest.gross)+' ЛК':'')+(w.loyal?' · самый верный акционер '+w.loyal.name:''),'Итоги недели')
    }
  }
}

export function assertSolvent(s){
  if(s.treasury){
    const {opening,volume,fees,paid}=s.treasury
    check(opening+volume-fees-paid===s.soloNet,'Расхождение журнала банка')
  }
  const rebates=s.list.reduce((n,c)=>n+Object.values(c.pool||{}).reduce((a,p)=>a+(p.rebate||0),0),0)
  check(rebates===(s.protectionSpent||0)&&protectionLeft(s)>=0,'Расхождение фонда возвратов')
  let total=s.burn+s.bank+(s.soloNet??0)-rebates+(s.bonusTop||0)+(s.protectionTop||0)
  if(s.club){
    check(!s.release||(Number.isSafeInteger(s.bonusTop||0)&&s.bonusTop>=0&&s.bonusTop===2*s.protectionTop&&s.bonusTop+s.protectionTop<=Math.max(0,s.peakHouse))||(!s.bonusTop&&!s.protectionTop),'Расхождение пополнений')
    const spent=s.users.reduce((n,u)=>n+(u.clubPaid||0),0)
    check(spent===(s.bonusSpent||0)&&Number.isSafeInteger(spent)&&spent>=0&&clubBalance(s)>=0,'Расхождение премиального фонда')
    total-=spent
  }
  check(Number.isSafeInteger(available(s))&&available(s)>=0,'Банк не покрывает ставки')
  for(const d of s.forecasts||[]){
    const ids=participants(d)
    check(ids.length===(d.solo?1:d.start?2:1)&&new Set(ids).size===ids.length&&stakes.includes(d.stake/100),'Ошибка банка прогнозов')
    total+=d.stake*ids.length
  }
  for(const u of s.users){check(Number.isSafeInteger(u.cash)&&u.cash>=0,'Отрицательный кошелёк');total+=u.cash+(u.reserved||0)}
  for(const c of s.list){
    let pooled=c.managerPaid||0
    for(const [who,p] of Object.entries(c.pool||{})){
      check(s.users[who]&&+who!==c.owner&&[p.balance,p.loss,p.paid,p.returned,p.deposited].every(n=>Number.isSafeInteger(n)&&n>=0)&&Number.isSafeInteger(p.floor??0)&&exposed(p)>=0&&(p.floor??0)>=0&&p.balance+p.loss+p.returned===p.deposited,'Ошибка игрового капитала')
      total+=p.balance
      pooled+=p.paid-p.loss
    }
    check(pooled===(c.poolNet||0),'Расхождение результата игры')
    total+=c.cash+c.fees+c.div+Object.values(c.book).reduce((a,p)=>{
      const batch=lots(p)
      check(batch.reduce((n,l)=>n+l.n,0)===p.n&&batch.reduce((n,l)=>n+l.cost,0)===p.cost,'Нарушение учёта партий')
      return a+batch.reduce((n,l)=>n+(l.pending||0),0)
    },0)
    const n=sold(c)
    check(n<=tier(c).float&&c.cash>=0&&c.div>=0&&c.fees>=0,'Нарушение резерва')
    if(n) check(quote(c,'sell',n).gross<=c.cash,'Недостаточно обеспечения')
  }
  check(total===(s.basis??s.users.length*12500000)+s.awards,'Расхождение баланса')
}

export const badges=[
 ['Мамкин инвестор','Купить акцию',1,10],['Генеральный директор','Открыть компанию',1,25],['Первый акционер','Привлечь инвестора',1,15],
 ['Верю в тебя','Держать 10 акций одной компании',10,20],['Бумажные руки','Продать через 30–60 минут',1,10],['Алмазные руки','Держать пакет три дня',3,50],
 ['Корзина коллег','Держать акции трёх компаний',3,30],['Первый плюс','Закрыть продажу с прибылью',1,10],['Креветка','Получить ровно 1 ЛК прибыли за продажу',1,40],
 ['Кит','Владеть минимум 30% выпуска',1,30],['Красный портфель','Две убыточные позиции без прибыльных',1,15],['Зелёный портфель','Две прибыльные позиции без убыточных',1,15],
 ['Баффет из бухгалтерии','Заработать 1 000 ЛК на продажах',1000,75],['В пять раз','Продать за пятикратную себестоимость',1,100],
 ['Собрание акционеров','Привлечь пять инвесторов одновременно',5,50],['Совет директоров','Собрать восемь акционеров одновременно',8,80],
 ['Отрицательный рост','Пережить просадку компании на 50%',1,20],['Последний звонок','Закрыть компанию',1,10],['Второй сезон','Повторно выйти на рынок',2,30],
 ['Олигарх районного масштаба','Открыть корпорацию',1,100],['Волк с бухгалтерии','Продать в 50 разных интервалах по компаниям',50,50],
 ['Пассивный доход','Получить дивиденды',1,25],['Последний оптимист','Купить самую дешёвую акцию',1,10],
 ['Доверительное управление','Исполнить заявку автоматически',1,20],['Капитализация','Достичь 10 000 ЛК по выпущенным акциям',10000,75],
 ['Новая вывеска','Повысить уровень компании',1,25],['На развитие','Реинвестировать комиссию',1,15],
 ['Мой первый оборот','Собрать 10 ЛК комиссии',10,20],['Десятая сделка','Продать в 10 разных интервалах по компаниям',10,15],
 ['Поймал дно','Держать позицию с прибылью от 20%',1,25],['Купил на хаях','Держать позицию с убытком от 20%',1,15],
 ['Дружба дружбой','Продать акции двух компаний',2,20],['Крупный план','Вложить 500 ЛК в портфель',500,30],
 ['Спасибо, что живой','Вернуть при продаже точную себестоимость',1,50],['Возвращение','Восстановить 90% пика после падения вдвое',1,75],
 ['С запасом','Пополнить резерв компании',1,10],
 ['Почти инсайдер','Продать за сутки до падения от 30%',1,0],
 ['Я же говорил','Дождаться роста на 50% за сутки после покупки',1,5],
 ['Спонсор банкротства','Закрыть позицию с потерей от 70%',1,0],
 ['Подушка безопасности','Получить 100 ЛК дивидендами',100,10],
 ['Пенсионный фонд','Держать акцию неделю',7,5],
 ['Финансовая независимость','Заработать 5 000 ЛК на продажах',5000,15],
 ['Торговал во сне','Автоматическая продажа с 00 до 06 по Кипру',1,0],
 ['Последний пассажир','Купить последнюю акцию и держать полчаса',1,0],
 ['Советский вкладчик','Удержать позицию при убытке 80%',1,0],
 ['Спасательный круг','Поддержать компанию при санации',1,0],
 ['Народное предприятие','Собрать 10 акционеров',10,10],
 ['Уоррен из бухгалтерии','Удвоить стоимость открытого портфеля',1,5],
 ['Снова здорово','Вернуться к прибыли после просадки открытого пакета на 50%',1,0],
 ['Пресс-служба','Опубликовать обращение директора',1,0],
 ['На всех хватит','Провести дополнительный выпуск',1,0],
 ['По доброй воле','Продать акцию по программе выкупа',1,0],
 ['Щедрый директор','Распределить спецдивиденды',1,0],
 ['Лучший директор','Победить в пятничном рейтинге',1,5],
 ['Обзор рынка','Подписаться на три компании',3,0],
 ['Долгая дистанция','Держать акцию 30 дней',30,10],
 ['Триумвират','Продать с прибылью акции трёх компаний',3,5],
 ['Стратег','Продать с прибылью по пяти заявкам',5,5],
 ['Пять звёзд','Собрать портфель из пяти компаний',5,0],
 ['Стабильный рост','Завершить три дня подряд с прибылью от игр',3,5]
].map(([name,desc,goal,pay],i)=>[name,desc,goal,[4,10,16,30].includes(i)?0:i<36?Math.floor(pay/10):pay])
const clubGoals={
  14:['Привлечь двух акционеров',2],15:['Привлечь трёх акционеров',3],
  46:['Привлечь четырёх акционеров одновременно',4],
  58:['Держать акции двух компаний неделю',2]
}
export function badgeFor(s,i){
  const b=badges[i]
  return s.club&&clubGoals[i]?[b[0],...clubGoals[i],b[3]]:b
}
export function progress(s,u){
  const id=u.id, own=s.list.filter(c=>c.owner===id&&(c.closed||s.t)-c.opened>=day),held=s.list.filter(c=>mature(s,c.book[id]))
  const investors=c=>Object.values(c.book).filter(p=>mature(s,p)).length
  const returns=held.map(c=>positionValue(c,id)/c.book[id].cost-1)
  const sales=s.trades.filter(x=>x.id===id&&x.side==='sell'&&x.age>=maturity&&!x.linked)
  const count=new Set(sales.map(x=>x.code+'/'+x.t)).size
  const old=held.map(c=>Math.floor((s.t-c.book[id].since)/day))
  const days=Math.max(0,...old)
  const profit=Math.max(0,Math.floor(sales.reduce((a,x)=>a+x.profit,0)/100))
  const total=held.reduce((a,c)=>a+c.book[id].cost,0)
  const max=(a,f)=>a.reduce((m,x)=>Math.max(m,f(x)),0)
  const values=[held.length+sales.length,own.length,max(own,investors),
    max(held,c=>matured(s,c.book[id])),sales.some(x=>x.age<=12*step),max(held,c=>Math.floor((s.t-c.book[id].since)/day)),
    held.length,sales.some(x=>x.profit>0),sales.some(x=>x.profit===100),
    held.some(c=>matured(s,c.book[id])>=tier(c).float*.3),returns.length>=2&&returns.every(v=>v<0),returns.length>=2&&returns.every(v=>v>0),
    Math.max(0,Math.floor(sales.reduce((a,x)=>a+x.profit,0)/100)),sales.some(x=>x.net>=5*x.basis),
    ...[5,8].map(()=>max(own,investors)),
    own.some(c=>c.drawdown),own.some(c=>c.closed),own.length,own.some(c=>c.level===3),count,!!u.div,held.some(c=>lots(c.book[id]).some(l=>s.t-l.since>=maturity&&l.low)),
    sales.some(x=>x.orderId)||held.some(c=>lots(c.book[id]).some(l=>s.t-l.since>=maturity&&l.auto)),max(own,c=>Math.floor(unit(c)*tier(c).float/100)),own.some(c=>c.upgrades),own.some(c=>c.reinvested),
    max(own,c=>Math.floor((c.fees+c.income)/100)),count,returns.some(v=>v>=.2),returns.some(v=>v<=-.2),
    new Set(sales.map(x=>x.code)).size,Math.floor(held.reduce((n,c)=>n+c.book[id].cost,0)/100),sales.some(x=>x.profit===0),own.some(c=>c.reborn),own.some(c=>c.added),
    u.timed,u.called,sales.some(x=>x.profit<=-.7*x.basis),Math.floor(u.div/100),days,profit,
    sales.some(x=>x.orderId&&Number(local(x.t).slice(-5,-3))<6),held.some(c=>lots(c.book[id]).some(l=>l.last&&s.t-l.since>=maturity)),
    returns.some(v=>v<=-.8),u.helped,max(own,investors),total>0&&held.reduce((a,c)=>a+positionValue(c,id),0)>=2*total,
    held.some(c=>c.book[id].underwater&&positionValue(c,id)>c.book[id].cost),own.some(c=>c.post),own.some(c=>c.extra),sales.some(x=>x.tender),
    own.some(c=>c.bonus),own.some(c=>c.wins),u.follow?.length,days,new Set(sales.filter(x=>x.profit>0).map(x=>x.code)).size,
    sales.filter(x=>x.orderId&&x.profit>0).length,held.length,max(own,c=>c.stable)
  ].map(v=>Number(v||0))
  if(s.club)values[58]=old.filter(x=>x>=7).length
  if(s.duo){
    const saleDays=rows=>new Set(rows.map(x=>date(x.t))).size
    const loyal=max(own,c=>max(Object.values(c.book),p=>p.n?Math.floor(((c.closed||s.t)-p.since)/day):0))
    values[6]=values[58]=days
    values[10]=Number(days>=1&&returns.every(v=>v<0))
    values[11]=Number(days>=1&&returns.every(v=>v>0))
    values[14]=values[15]=values[46]=loyal
    values[31]=saleDays(sales)
    values[54]=u.follow?.some(code=>{const w=u.watch?.[code];return w&&(w.stock||w.drop||w.above||w.below)})?3:0
    values[56]=saleDays(sales.filter(x=>x.profit>0))
  }
  return values
}
export function awards(s){
  for(const c of s.list)for(const [id,p] of Object.entries(c.book))if(p.n){
    if(positionValue(c,id)<=p.cost*.5)p.underwater=true
  }else delete p.underwater
  for(const u of s.users)progress(s,u).forEach((value,i)=>{
    const [name,,goal,pay]=badgeFor(s,i)
    if(value<goal||Object.hasOwn(u.badges,i))return
    u.badges[i]=s.t
    s.awards+=pay*100
    move(s,u.id,pay*100,'Награда · '+name)
  })
}

const exposed=p=>p.balance-(p.floor||0)
export const playCapital=c=>Object.values(c.pool||{}).reduce((n,p)=>n+exposed(p),0)
function exitPool(s,c,id){
  const p=c.pool?.[id]
  check(p?.balance>0,'Нет доступного остатка')
  move(s,id,p.balance,'Возврат игрового капитала',c.code)
  alertUser(s,id,c,'Возвращено '+funds(p.balance)+' ЛК')
  p.returned+=p.balance
  p.balance=0;p.floor=0
}
export const protectionCapital=5000000
export const protectionLeft=s=>protectionCapital+(s.protectionTop||0)-(s.protectionSpent||0)
export const rebateBudget=s=>!s.release?protectionLeft(s):Math.max(0,protectionLeft(s)-(s.rebateDate===date(s.t)?s.rebateFloor:Math.floor(protectionLeft(s)*.99)))
export const dailyLeft=(s,u)=>5000-(u.rebateDay===date(s.t)?u.todayRebate:0)
function playPool(s,c,id,a,draw,verified){
  check(c&&id===c.owner&&!c.launch&&(!c.rescue||c.table||verified),'Играть может только владелец активной компании')
  const total=playCapital(c),t=c.table
  check(t?a.table===t.key:!a.table,'Раунд уже изменился')
  const stake=amount(t?.stake??a.stake,Math.min(total,10000000))
  const rows=s.users.filter(u=>c.pool?.[u.id]?.balance).map(u=>({id:u.id,p:c.pool[u.id]}))
  check(t||verified||rows.every(r=>!linked(s,c,r.id)),'Связанный инвестор должен забрать вклад')
  const outcome=verified||casinoRound(t,a,draw)
  if(outcome.table){
    c.table=outcome.table
    c.table.key??=a.roundId
    c.table.until??=s.t+3*step
    return null
  }
  delete c.table
  const {face,game,paid}=outcome
  const net=paid-stake,win=net>=0
  let left=Math.abs(net)
  for(const r of rows){
    const product=BigInt(Math.abs(net))*BigInt(exposed(r.p))
    r.part=Number(product/BigInt(total))
    r.rest=Number(product%BigInt(total))
    left-=r.part
  }
  rows.sort((a,b)=>b.rest-a.rest)
  for(let i=0;i<left;i++)rows[i].part++
  let fee=0,restored=0,rebate=0
  for(const {id:who,p,part} of rows){
    if(!part)continue
    let pay=0,back=0
    if(win){
      back=Math.min(part,p.loss)
      p.balance+=back;p.loss-=back;restored+=back
      const gain=part-back,cut=Math.floor(gain/10)
      fee+=cut;pay=gain-cut;p.paid+=pay
      move(s,who,pay,'Прибыль инвестора',c.code)
      alertUser(s,who,c,'Восстановлено '+funds(back)+' ЛК · доход '+funds(pay)+' ЛК')
    }else{
      p.balance-=part;p.loss+=part
      const u=s.users[who],credit=Math.min(Math.floor(part/4),dailyLeft(s,u),rebateBudget(s))
      if(credit){
        u.todayRebate=5000-dailyLeft(s,u)+credit
        u.rebateDay=date(s.t)
        p.rebate=(p.rebate||0)+credit
        if(s.release&&s.rebateDate!==date(s.t)){s.rebateDate=date(s.t);s.rebateFloor=Math.floor(protectionLeft(s)*.99)}
        rebate+=credit;s.protectionSpent=(s.protectionSpent||0)+credit
        move(s,who,credit,'Возврат части потерь',c.code)
      }
      alertUser(s,who,c,'Потеря '+funds(part)+' ЛК · возврат '+funds(credit)+' ЛК')
      if(p.floor&&p.balance===p.floor)exitPool(s,c,who)
    }
  }
  s.bank-=net
  move(s,id,fee,'Прибыль управляющего',c.code)
  c.managerPaid=(c.managerPaid||0)+fee
  c.poolNet=(c.poolNet||0)+net
  c.turnover=(c.turnover||0)+stake
  c.roundCount=(c.roundCount||0)+1
  c.poolLog=[{t:s.t,stake,game,face,net,fee,restored,rebate},...(c.poolLog||[])].slice(0,20)
  if(s.release){
    s.managedWeek=[...(s.managedWeek||[]).filter(x=>x.t>s.t-7*day),{code:c.code,owner:id,t:s.t,stake,result:net-fee}]
    for(const u of s.users)if(u.follow?.includes(c.code)&&!c.pool?.[u.id]?.balance&&Math.abs(net)>=100000)alertUser(s,u.id,c,'Игра на вклады · '+funds(net)+' ЛК')
  }
  news(s,c,(titles[game]||games[game])+' · '+(win?'+':'')+funds(net)+' ЛК','Игра')
  return net/100
}
function finishIdle(s,c){
  const t=c.table
  if(!t)return
  let pick='cash'
  if(t.game==='blackjack')pick='stand'
  if(t.game==='mines'&&!t.safe.length)pick=0
  if(t.game==='higher_lower'&&!t.hits){
    const {up,down}=hiCounts(t)
    pick=up>down?'up':'down'
  }
  while(c.table){
    let roundId
    do{roundId='auto_'+(++s.seq)}while(Object.hasOwn(s.receipts||{},'event/'+roundId))
    act(s,c.owner,{type:'poolGame',code:c.code,table:t.key,pick,roundId})
    pick='cash'
  }
}
export function act(s,id,a,flip,verified) {
  check(Number.isInteger(id)&&s.users[id],'Неизвестный игрок')
  const c=s.list.find(c=>c.code===a.code&&!c.closed)
  let result
  check(!s.paused||a.type==='admin','Рынок на паузе')
  switch(a.type){
    case 'admin':
      check(id===0&&stakes.includes(a.limit)&&typeof a.pause==='boolean','Проверьте права и лимит')
      s.paused=a.pause;s.adminLimit=a.limit
      return
    case 'policy':{
      const p=c?.pool?.[id]
      check(s.release&&p?.balance&&!c.native&&Array.isArray(a.allowed)&&a.allowed.every(g=>typeof g==='string'&&Object.hasOwn(titles,g)),'Проверьте ограничения')
      p.allowed=[...new Set(a.allowed)];p.limit=amount(a.limit,100000)
      break
    }
    case 'watch':{
      check(c&&[a.above,a.below,a.drop].every(x=>Number.isSafeInteger(x)&&x>=0&&x<=10000000)&&a.drop<100,'Проверьте пороги')
      const u=s.users[id]
      u.ipo=!!a.ipo
      u.watch??={}
      u.watch[c.code]={above:a.above,below:a.below,drop:a.drop,stock:!!a.stock,free:sold(c)<tier(c).float,high:unit(c)}
      break
    }
    case 'session':{
      check(c&&!c.launch&&c.owner===id,'Выберите свою открытую компанию')
      if(a.active===true)play(s,c)
      else if(a.active===false)delete c.playUntil
      else throw Error('Неизвестный статус')
      break
    }
    case 'forecast':enterForecast(s,c,id,a);break
    case 'withdrawForecast':{
      const d=s.forecasts?.find(x=>x.code===c?.code&&x.key===a.key&&!x.start&&participants(x).includes(id))
      check(d,'Ставку уже приняли или вернули')
      finishForecast(s,c,d,'Отмена')
      break
    }
    case 'open':issue(s,id,a);break
    case 'trade': result=trade(s,id,c,a.side,a.n,a.total);break
    case 'privacy':s.users[id].private=!s.users[id].private;break
    case 'follow':{
      check(c,'Компания закрыта')
      const u=s.users[id],set=new Set(u.follow||[])
      if(set.has(c.code))set.delete(c.code);else set.add(c.code)
      u.follow=[...set];break
    }
    case 'accept':{
      check(c?.tender&&!c.rescue&&s.t<c.tender.until&&matured(s,c.book[id])&&!linked(s,c,id),'Выкуп недоступен')
      const price=tenderPrice(c)
      check(price===a.total&&price>0&&c.cash-obligations(c)>=c.capital*.2+price,'Проверьте цену и резерв')
      const p=c.book[id]
      p.lots??=lots(p)
      const l=p.lots[0],basis=Math.round(l.cost/l.n)
      check(l.since<c.lastTender&&!l.linked,'Нужна акция, купленная до объявления')
      l.n--;l.cost-=basis;p.n--;p.cost-=basis
      if(!l.n)p.lots.shift()
      p.since=p.lots[0]?.since
      c.cash-=price
      move(s,id,price,'Обратный выкуп',c.code)
      s.users[id].profits+=price-basis
      s.trades.push({id,t:s.t,age:s.t-l.since,code:c.code,side:'sell',price,point:c.points.length,n:1,gross:price,fee:0,net:price,basis,profit:price-basis,tender:true})
      if(!--c.tender.n)delete c.tender
      mark(s,c,'Добровольный выкуп · 1 шт.',price)
      break
    }
    case 'support':{
      check(c?.rescue&&qty(c,id),'Помочь могут акционеры при санации')
      const v=amount(a.value,Math.ceil((c.capital*.1-c.cash)/100))*100
      move(s,id,-v,'Помощь компании',c.code)
      s.users[id].helped=true;c.support??={};c.support[id]=(c.support[id]||0)+v;c.cash+=v
      rescue(s,c);mark(s,c,'Помощь акционера')
      break
    }
    case 'cancel':{
      const o=s.orders.find(x=>x.key===a.key&&x.id===id&&!x.status)
      check(o,'Заявка уже закрыта');o.status='Отменена';break
    }
    case 'advance':advance(s,s.t+amount(a.steps,2016)*step);break
    case 'invest':{
      check(!c?.table&&!c?.native,'Дождитесь конца раунда')
      check(c&&!c.launch&&!c.rescue&&!linked(s,c,id),'Нужна независимая активная компания')
      check(!s.forecasts?.some(d=>d.code===c.code&&participants(d).includes(id)),'Сначала дождитесь расчёта прогноза')
      const n=amount(a.value,100000)*100
      check([0,25,50,75].includes(a.protect??0),'Выберите порог выхода')
      move(s,id,-n,'Вклад в игровой капитал',c.code)
      c.pool??={}
      const p=c.pool[id]??={balance:0,loss:0,paid:0,returned:0,deposited:0}
      if(s.release){
        check(Array.isArray(a.allowed)&&a.allowed.length&&a.allowed.every(g=>typeof g==='string'&&Object.hasOwn(titles,g)),'Выберите разрешённые игры')
        p.allowed=[...new Set(a.allowed)];p.limit=amount(a.limit,100000)
      }
      p.balance+=n;p.deposited+=n;p.floor=(p.floor||0)+n*(a.protect||0)/100
      alertUser(s,c.owner,c,'Игровой капитал пополнен на '+funds(n)+' ЛК')
      break
    }
    case 'exitPool':
      check(!c?.table&&!c?.native,'Дождитесь конца раунда')
      check(c,'Компания не найдена')
      exitPool(s,c,id)
      break
    case 'poolGame':
    case 'event':{
      const pooled=a.type==='poolGame'
      if(pooled){
        check(a.roundId,'Нужен номер раунда')
        a={...a,kind:'game'}
      }
      check(c&&!c.launch&&Object.hasOwn(eventNames,a.kind)&&!['returned','absent'].includes(a.kind),'Выберите компанию и событие')
      if(a.roundId!==undefined){
        check(typeof a.roundId==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(a.roundId),'Неверный номер события')
        s.receipts??={}
        check(!Object.hasOwn(s.receipts,'event/'+a.roundId),'Событие уже учтено')
      }
      if(a.kind==='game') {
        if(pooled){
          a.value=playPool(s,c,id,a,flip,verified)
          if(a.value==null){s.receipts['event/'+a.roundId]=s.t;play(s,c);break}
        }
        else {
          if(!verified)amount(Math.abs(a.value),100000)
          if(s.live)s.basis-=a.value*100
          else move(s,c.owner,a.value*100,'Тестовый раунд',c.code)
          s.bank-=a.value*100
          if(s.club)c.firstGame??=s.t
        }
        for(const d of [...(s.forecasts||[])])if(d.minutes>=10080&&d.code===c.code&&d.roundAt==null&&d.start&&s.t>=d.start+(d.solo?step:0)){
          if(atBound(c))finishForecast(s,c,d,'Курс на пределе')
          else {d.open=c.base;d.roundAt=s.t}
        }
        play(s,c)
      }
      if(a.roundId)s.receipts['event/'+a.roundId]=s.t
      if(c.asleep)c.events.push({kind:'returned'})
      c.asleep=false;c.last=s.t
      c.events.push({kind:a.kind,value:a.value,pooled})
      clearPeriod(s,c)
      break
    }
    default:
      check(c,'Компания не найдена')
      if(a.type==='order')place(s,id,c,a)
      else management(s,id,c,a)
  }
  orders(s);processForecasts(s);awards(s);assertSolvent(s)
  return result
}

// Deterministic fixtures. Only the local lab imports these accounts.
export function seed(now=Date.now()){
  const s=empty(now-12*3600000)
  const examples=[
    ['NOVA','Новая волна','orbit','#88d8ba',1,'Ловим волну до планёрки'],
    ['MOKA','Кофейный трест','sun','#f8bf73',0,'Стабильный источник бодрости'],
    ['SEVR','Северный порт','anchor','#88bcff',2,'Держим курс на север'],
    ['PIK','Пик формы','peak','#cbadff',3,'Выше только потолок'],
    ['VOLT','Вольт','bolt','#ff9585',1,'Работаем под напряжением']]
  examples.forEach(([code,name,logo,color,level,motto],i)=>issue(s,i+1,{code,name,logo,color,level,motto}))
  for(let i=0;i<144;i++){
    s.list.forEach((c,j)=>{
      if((i+j)%3===0) {
        const value=Math.round((Math.sin(i*.42+j*4)+.47*Math.cos(i*.19+j)+.08)*(110+j*40))
        c.events.push({kind:'game',value})
        move(s,c.owner,value*100,'Учебный раунд',c.code);s.bank-=value*100
        c.last=s.t
      }
      if(i===90+j*6)trade(s,6+j,c,'buy',3,quote(c,'buy',3).net)
      if(i===114+j*4)trade(s,11,c,'buy',2,quote(c,'buy',2).net)
    })
    advance(s,s.t+step)
  }
  awards(s);assertSolvent(s)
  return s
}

export function duoSeed(now=Date.now()){
  const s=empty(now)
  s.users.length=2
  s.duo=true
  s.users[0].name='Лев'
  issue(s,0,{code:'DUO',name:'Два капитана',logo:'anchor',color:'#88d8ba',level:0})
  s.users[1].follow=['DUO']
  return s
}

export function clubSeed(size,now=Date.now()){
  check(size===5||size===6,'Нужно 5 или 6 игроков')
  const s=empty(now)
  s.club=true
  s.users.length=size
  const rows=[['NOVA','Новая волна','orbit','#88d8ba'],['MOKA','Кофейный трест','sun','#f8bf73'],['SEVR','Северный порт','anchor','#88bcff']]
  rows.forEach(([code,name,logo,color],i)=>issue(s,i+1,{code,name,logo,color,level:i===1?1:0}))
  return s
}

// Called only inside the local PostgreSQL transaction, with a round read back from SQL.
export function settleNative(s,id,code,r){
 const c=owned(s,id),stake=r.bet*100,paid=r.payout*100
 check(r.status==='finished'&&Number.isSafeInteger(paid)&&paid>=0&&Number.isSafeInteger(stake)&&stake>0,'Неверный результат')
 const roundId=r.id
 if(code){
   check(c?.code===code&&r.bet<=policy(c,r.game),'Превышен лимит инвестора')
   act(s,id,{type:'poolGame',code,stake,roundId},null,{game:r.game,paid,face:titles[r.game]})
 }else if(c&&!c.launch){
   act(s,id,{type:'event',kind:'game',code:c.code,roundId,value:r.payout-r.bet},null,true)
 }else{
   move(s,id,paid-stake,'Личный раунд · '+titles[r.game])
   s.bank+=stake-paid
 }
 assertSolvent(s)
}
