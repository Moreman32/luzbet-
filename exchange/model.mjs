// All balances and orders use integer hundredths of one test LK.
export const tiers = [
  {name:'ИП', capital:2500, float:20, ceiling:100, owner:50},
  {name:'ООО', capital:10000, float:50, ceiling:150, owner:100},
  {name:'ПАО', capital:35000, float:100, ceiling:250, owner:150},
  {name:'Корпорация', capital:100000, float:150, ceiling:500, owner:225},
]
export const modes=['Паника','Медвежий рынок','Равновесие','Бычий рынок','Эйфория']
export const step=300000, day=86400000
export const logos=['anchor','diamond','sun','peak','orbit','bolt','cube','crown']
export const funds=n=>(n/100).toLocaleString('ru-RU',{maximumFractionDigits:2})
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
export const tier=c=>c.extra?{...tiers[c.level],float:tiers[c.level].float+c.extra}:tiers[c.level]
export const curve=k=>1+Math.min(k,20)*.01+Math.max(0,k-20)*.0008
export const lots=p=>p?.n?(p.lots||[{n:p.n,cost:p.cost,since:p.since,pending:p.pending||0,low:p.low,auto:p.auto}]):[]
export const matured=(s,p)=>lots(p).filter(l=>s.t-l.since>=6*step).reduce((a,l)=>a+l.n,0)
export function reputation(c,t){
  const summary=n=>{
    const rows=(c.days||[]).filter(x=>x.t>t-n*day)
    return {days:rows.length,wins:rows.filter(x=>x.net>0).length,net:rows.reduce((a,x)=>a+x.net,0)}
  }
  const week=summary(7),month=summary(30)
  const score=Math.round(100*((week.wins+2)/(week.days+4)*.6+(month.wins+3)/(month.days+6)*.4))
  return {week,month,score}
}
export const qty=(c,id)=>c.book[id]?.n||0
export const sold=c=>Object.values(c.book).reduce((a,p)=>a+p.n,0)
export const owned=(s,id)=>s.list.find(c=>c.owner===id&&!c.closed)
export function check(ok,msg){if(!ok) throw Error(msg)}
export const clock=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Nicosia',dateStyle:'short',timeStyle:'short'})
export const local=t=>clock.format(t)
export const date=t=>local(t).slice(0,10)
export const amount=(n,max=1e9)=>{check(Number.isSafeInteger(n)&&n>=1&&n<=max,'Проверьте сумму или количество');return n}
export function supply(c) {
  // One fixed marginal ladder per clearing period. Buys climb it, sales descend.
  // Never raise the ladder merely because the same investor just bought shares.
  const cap=Math.floor(c.cash*0.9/Math.max(1,sold(c)))
  return Math.max(0,Math.min(tier(c).ceiling*100, cap))
}
export function unit(c,k=sold(c)) {
  return Math.min(c.limit,Math.max(1,Math.round(c.base*(c.ladder?.[k]??(c.curve?curve(k):1+.2*k/tier(c).float)))))
}
// Distribute 80% of trading fees remaining after the owner's share;
// preserve the other 20% for the company's collateral reserve.
export const dividendContribution=(fee,ownerCut)=>Math.max(0,Math.floor(Math.max(0,fee-ownerCut)*.8))
// Profit is recorded in whole LK; account balances and dividends are cents.
// A positive game day unlocks at most 15% of its net profits from the
// already-funded dividend reserve. No profits or no reserve => no payout.
export const dividendPayoutCap=(reserve,profitLK)=>Math.min(reserve,Math.max(0,Math.floor(profitLK*15)))
export const profitRate=10
export function quote(c,side,n,id) {
  check(['buy','sell'].includes(side),'Неизвестная операция')
  const count=sold(c), buy=side==='buy'
  amount(n,tier(c).float)
  check(buy?count+n<=tier(c).float:count>=n,'Недостаточно акций')
  const last=unit(c,buy?count+n:count-n+1)
  let gross=0
  for(let i=0;i<n;i++) gross+=unit(c,buy?count+1+i:count-i)
  const fee=Math.ceil(gross*3/100)
  let basis=0,participation=0,carry=0
  if(!buy&&id!=null){
    const p=c.book[id]
    check(p?.n>=n,'Недостаточно акций в портфеле')
    let left=n
    for(const l of lots(p)){
      const take=Math.min(left,l.n)
      basis+=Math.round(l.cost*take/l.n)
      left-=take
      if(!left)break
    }
    const gain=gross-fee-basis-(p.loss||0)
    carry=Math.max(0,-gain)
    participation=Math.floor(Math.max(0,gain)*profitRate/100)
  }
  return {gross,fee,last,participation,carry,basis,net:buy?gross+fee:gross-fee-participation}
}
export const positionValue=(c,id)=>qty(c,id)?quote(c,'sell',qty(c,id),id).net:0
export function metrics(c,t) {
  const since=t-day, pts=c.points.filter(p=>p.t>=since)
  const open=c.points.findLast(p=>p.t<since)?.price??c.points[0]?.price??1000
  const prices=[open,...pts.map(p=>p.price)]
  const move=unit(c)/open-1
  const hour=unit(c)/(c.points.findLast(p=>p.t<=t-3600000)?.price??open)-1
  const holders=Object.values(c.book).filter(p=>p.n>0)
  const whale=holders.some(p=>p.n>tier(c).float*.3)
  const status=c.closed?'Закрыта':c.launch?'Подписка':c.rescue?'Санация':hour<-.4?'Кровавая баня':move>.8?'Перегрев':hour>.3?'Ракета':c.reborn?'Феникс':t-c.last>=day*2?'Спящая':c.stable>=3?'Голубая фишка':modes[c.mode]
  return {open,move,hour,status,whale,holders:holders.length,high:Math.max(...prices),low:Math.min(...prices),volume:pts.reduce((a,p)=>a+(p.volume||0),0)}
}

// Signals only come from observed events. A quiet interval never changes a quote.
export function signals(c,b,t) {
  const scale=250*(tier(c).capital/2500)**.18
  const net=b.net||0
  const prev=c.activity.filter(x=>x.t>t-day)
  const prior=prev.reduce((a,x)=>a+x.net,0)
  const streak=net?Math.sign(net)===Math.sign(c.streak)?c.streak+Math.sign(net):Math.sign(net):c.streak
  const financial=net?Math.tanh(net/scale)*.68+
    .13*(Math.tanh((prior+net)/scale)-Math.tanh(prior/scale))+
    .09*Math.tanh(streak/3)+.1*Math.tanh((b.best+b.worst)/(2*scale)):0
  const achievementScore=Math.min(1,(b.achievement||0)*.15+(b.secret||0)*.3+(b.egg||0)*.18+
    (b.quiz||0)*.32+(b.challenge||0)*.36+(b.leader||0)*.4)
  const strength=(b.broke?-1:0)+(b.recovery ? .25 : 0)+(net ? .35*Math.tanh(net/tier(c).capital):0)
  const attendance=(b.returned ? .4 : 0)-(b.absent ? .5 : 0)
  // Casino outcomes should visibly move the market, even for small companies.
  // Non-game events retain their existing influence; empty intervals stay flat.
  const raw=.52*financial+.15*achievementScore+.15*strength+.05*attendance
  const trend=raw&&Math.sign(raw)===Math.sign(c.momentum)?1.15:1
  // Net flow from independent holders influences the next matching signal only.
  const flow=Object.values(c.flow||{}).map(x=>(x.rows||[x]).reduce((a,r)=>a+(r.t>t-day?r.n:0),0))
  const crowd=flow.filter(n=>n&&Math.sign(n)===Math.sign(raw)).length
  const pressure=Math.min(.18,Math.max(0,crowd-1)*.045)
  const heat=c.score>1.8&&raw<0 ? .04 : 0
  const trust=(reputation(c,t).score-50)/100
  const concentration=Math.max(0,...Object.values(c.book||{}).map(p=>p.n))/tier(c).float
  const impact=1+pressure+heat+trust*.12*Math.sign(raw)
  const inertia=c.score>1.25&&streak<5 ? .65 : 1
  // Stronger but bounded reaction to actual events, with the established trend,
  // crowd, concentration and solvency protections still applied.
  const impulse=inertia*clamp(2.15*raw*trend*impact*(raw>0&&concentration>.5 ? .94 : 1),-.75,.65)
  const momentum=clamp(.65*c.momentum+impulse,-1,1)
  const score=clamp((1-.07*inertia)*c.score+impulse,Math.log(.05),Math.log(tier(c).ceiling/10))
  return {score,pressure,heat,base:Math.round(1000*Math.exp(score)),streak,momentum,
    mode:momentum>.68?4:momentum>.16?3:momentum<-.68?0:momentum<-.16?1:2,
    activity:[...prev,{net,t}]}
}
export function aggregate(rounds) {
  const b={net:0,best:0,worst:0}
  for(const x of rounds) {
    if(x.kind==='game'){b.net+=x.value;b.best=Math.max(x.value,b.best);b.worst=Math.min(x.value,b.worst)}
    else b[x.kind]=(b[x.kind]||0)+1
  }
  return b
}
export function candles(points,t,range) {
  const duration=range*3600000, width=({1:5,6:5,24:30,168:180,720:720})[range]*60000
  const start=Math.floor((t-duration)/width)*width
  let price=points.findLast(p=>p.t<start)?.price
  const data=points.filter(p=>p.t>=start)
  const bars=[]
  for(let i=0,at=start;at<=t;at+=width){
    let open=price,hi=price,lo=price,volume=0
    while(i<data.length&&data[i].t<at+width){
      const p=data[i++];price=p.price;open??=price
      hi=Math.max(hi??price,price);lo=Math.min(lo??price,price);volume+=p.volume||0
    }
    if(price!=null) bars.push({at,open,hi,lo,close:price,volume})
  }
  return bars
}
