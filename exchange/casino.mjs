import {check,amount} from './model.mjs'

export const games={coin:'Орёл или решка',roulette:'Рулетка',blackjack:'Блэкджек',crash:'Краш',dice:'Кости',mines:'Мины',higher_lower:'Выше или ниже',plinko:'Плинко',horse:'Скачки'}
export const weights=[300,200,150,120,90,70,45,25]
export const odds=weights.map(w=>Math.floor(95000/w))
export const bins={
 low:[1000,300,160,140,110,95,50,95,110,140,160,300,1000],
 medium:[3300,1100,400,200,110,55,30,55,110,200,400,1100,3300],
 high:[17000,2400,800,200,63,20,20,20,63,200,800,2400,17000]
}
export const rank=i=>['2','3','4','5','6','7','8','9','10','J','Q','K','A'][i]
export function points(cards){
 let n=cards.reduce((sum,c)=>sum+(c===12?1:Math.min(10,c+2)),0)
 return n<=11&&cards.includes(12)?n+10:n
}
const red=[1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]
const floor=Math.floor
export function secureDraw(n){
 const limit=floor(4294967296/n)*n
 let x
 do{x=crypto.getRandomValues(new Uint32Array(1))[0]}while(x>=limit)
 return x%n
}
export function hiCounts(r){
 return r.deck.reduce((a,n,i)=>{if(i!==r.card)a[i>r.card?'up':'down']+=n;return a},{up:0,down:0})
}
export function casinoRound(prior,a,draw=secureDraw){
 const game=prior?.game??a.game??'coin'
 check(Object.hasOwn(games,game)&&typeof game==='string','Неизвестная игра')
 const stake=prior?.stake??a.stake
 const done=(paid,face)=>({game,stake,paid:Math.min(500000000,floor(paid)),face})
 const mul=(x,face)=>done(stake*x/100,face)
 const r=prior??{game,stake}
 const pick=a.pick
 const valid=ok=>check(ok,'Проверьте параметры игры')
 const choose=arr=>{
   let v=draw(arr.reduce((n,x)=>n+x,0))
   return arr.findIndex(x=>(v-=x)<0)
 }
 const card=()=>{const i=choose(r.deck);r.deck[i]--;return i}
 const pending=()=>({table:r})
 switch(game){
 case 'coin':{
   valid(['heads','tails'].includes(pick))
   const face=draw(2)?'heads':'tails'
   return done(face===pick?2*stake:0,face)
 }
 case 'roulette':{
   const n=draw(37),color=n===0?'zero':red.includes(n)?'red':'black'
   const face=n+' · '+({zero:'зеро',red:'красное',black:'чёрное'})[color]
   if(Number.isInteger(pick)){valid(pick>=0&&pick<=36);return done(n===pick?36*stake:0,face)}
   const choices={red:color==='red',black:color==='black',even:n&&n%2===0,odd:n%2,low:n&&n<=18,high:n>=19}
   valid(typeof pick==='string'&&Object.hasOwn(choices,pick))
   return done(choices[pick]?2*stake:0,face)
 }
 case 'dice':{
   const chance=amount(a.chance,95)
   valid(chance>=2&&['under','over'].includes(pick))
   const n=draw(10000),win=pick==='under'?n<chance*100:n>=(100-chance)*100
   return done(win?stake*97/chance:0,(n/100).toFixed(2))
 }
 case 'crash':{
   const target=amount(a.target,1000000)
   valid(target>=101)
   const N=2147483647,x=Math.min(1000000,Math.max(100,floor(97*N/(N-draw(N)))))
   return mul(x>=target?target:0,'Крах ×'+(x/100).toFixed(2))
 }
 case 'horse':{
   const i=amount(pick,8)-1,winner=choose(weights)
   return mul(winner===i?odds[i]:0,'Победитель №'+(winner+1))
 }
 case 'plinko':{
   valid(typeof pick==='string'&&Object.hasOwn(bins,pick))
   const path=Array.from({length:12},()=>draw(2)),k=path.reduce((n,x)=>n+x,0)
   return mul(bins[pick][k],path.map(x=>x?'↘':'↙').join('')+' ×'+bins[pick][k]/100)
 }
 case 'mines':{
   if(!prior){r.mines=amount(a.mines,24);r.safe=[];r.mult=1;return pending()}
   if(pick==='cash'&&r.safe.length)return done(r.offer,'Открыто '+r.safe.length)
   valid(Number.isInteger(pick)&&pick>=0&&pick<25&&!r.safe.includes(pick))
   const left=25-r.safe.length
   if(draw(left)<r.mines)return done(0,'Мина · поле '+(pick+1))
   r.safe.push(pick);r.mult*=left/(left-r.mines)
   r.offer=Math.min(500000000,floor(stake*.97*r.mult+1e-7))
   return left-r.mines===1?done(r.offer,'Все клетки открыты'):pending()
 }
 case 'higher_lower':{
   if(!prior){r.deck=Array(13).fill(4);r.card=card();r.mult=1;r.hits=0;return pending()}
   if(pick==='cash'&&r.hits)return done(r.offer,'Серия '+r.hits)
   const counts=hiCounts(r)
   valid(['up','down'].includes(pick)&&counts[pick]>0)
   let next
   do{next=card()}while(next===r.card)
   const result=rank(r.card)+' → '+rank(next)
   if((next>r.card)!==(pick==='up'))return done(0,result)
   r.mult*=(counts.up+counts.down)/counts[pick];r.hits++;r.card=next
   r.offer=Math.min(500000000,floor(stake*Math.min(10000,.97*r.mult)+1e-7))
   const {up,down}=hiCounts(r)
   return !up&&!down||r.hits>=20?done(r.offer,result):pending()
 }
 case 'blackjack':{
   if(!prior){
     r.deck=Array(13).fill(24);r.hand=[card(),card()];r.dealer=[card()]
   }else{
     valid(['hit','stand'].includes(pick))
     if(pick==='hit')r.hand.push(card())
   }
   const player=points(r.hand)
   if(player>21)return done(0,'Перебор · '+player)
   if(player<21&&(!prior||pick==='hit'))return pending()
   while(points(r.dealer)<17)r.dealer.push(card())
   const dealer=points(r.dealer),bj=player===21&&r.hand.length===2,dbj=dealer===21&&r.dealer.length===2
   return mul(bj&&!dbj?250:dbj&&!bj?0:dealer>21||player>dealer?200:player===dealer?100:0,player+' против '+dealer)
 }
 }
}
