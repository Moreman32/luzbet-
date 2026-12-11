import {fairInts} from '../fair.js?v=2.9.1';

export const caps=[5,20,100,500,1000];
export const amount=s=>s.safe+(s.phase==='LOST'?0:Math.floor(s.units/10000));
export const shop=(s,i)=>(s.map[25+s.turn-2+i]+17*i)%60;
export const price=id=>20+10*Math.floor(id/12);
export const weak=s=>(s.turn+s.map[16])%3;
export function event(s,lane){

  if(s.turn>=8)return 115+2*s.zone+s.map[16]%2;
  return s.route[s.turn*2+lane];
}
export function odds(s,move){
  const mode=move%3,id=event(s,Math.floor(move/3));
  const easy=s.rules===2&&s.zone===0;
  let chance=Math.min(96,(easy?[95,78,52]:[89,72,48])[mode]-4*s.zone+id%7-3+Math.min(30,s.bonus)+(s.turn>=8&&weak(s)===mode?9:0));
  const keep=s.hp===1&&!s.shield?0:Math.min(90,(easy?68+id%4*3:45+id%4*5)+s.armor);
  chance=Math.max(chance,Math.floor(100*(100-keep)*s.units/(100*s.ceiling-keep*s.units)));
  const win=Math.min(s.ceiling,Math.floor(s.units*(10000-(100-chance)*keep)/(100*chance)));
  return {chance,keep,win,lose:Math.floor(s.units*keep/100),id,mode};
}
// Optional roadside encounters draw from unused map values, never from hidden rolls.
export function visitor(s){
  const i=[1,3,6].indexOf(s.turn);
  if(i<0||s.met===s.turn||s.phase!=='PLAYING')return -1;
  return (s.map[31]%6+i*(s.map[32]%2?1:5))%6;
}
export const deals=[
  [15,'+12 п.п. к шансу',0,0,12,0,0],[35,'−16 терпения боссу',0,0,0,0,16],
  [20,'+2 сердца',2,0,0,0,0],[30,'+1 щит',0,1,0,0,0],
  [25,'+18 п.п. к шансу',0,0,18,0,0],[15,'+25 п.п. к остатку',0,0,0,25,0],
  [10,'+1 сердце',1,0,0,0,0],[25,'−12 терпения боссу',0,0,0,0,12],
  [30,'+1 щит',0,1,0,0,0],[20,'+15 п.п. к шансу',0,0,15,0,0],
  [20,'+30 п.п. к остатку',0,0,0,30,0],[40,'−20 терпения боссу',0,0,0,0,20]
];
export function bargain(s,index){
  const [cost,,hp,shield,bonus,armor,boss]=deals[index];
  if(s.coins<cost)return 'Мало монет';
  if(hp&&s.hp>=5||shield&&s.shield>=3||bonus&&s.bonus>=30||armor&&s.armor>=45||boss&&s.boss<=1)return 'Уже максимум';
  return '';
}
export function start(zone,bet,map){
  const route=[];
  for(let i=0;i<16;i++){
    const pool=(base,n)=>Array.from({length:n},(_,j)=>base+j).filter(x=>!route.includes(x));
    let choices=i%2&&map[i]<1800?pool(100+zone*3,3):[];
    if(!choices.length)choices=pool(zone*20+(i%2)*10,10);
    route.push(choices[map[i]%choices.length]);
  }
  return {rules:2,route,met:0,safe:0,zone,map,turn:0,phase:'PLAYING',hp:3,shield:0,coins:50,armor:0,bonus:0,
    boss:100,bag:[],bought:false,units:bet*9700,ceiling:bet*10000*caps[zone]};
}
export function use(s,kind,p){
  const effects=[[p,0,0,0,0,0],[0,1+Math.floor((p-1)/3),0,0,0,0],[0,0,20*p,0,0,0],
   [0,0,0,4*p,0,0],[0,0,0,0,8*p,0],[0,0,0,0,0,6*p],[1,0,10*p,0,0,0],
   [0,0,0,2*p,5*p,0],[0,1,0,2*p,0,0],[0,0,10*p,0,0,4*p],[1,0,0,0,5*p,0],[0,1,10*p,0,0,0]];
  const [hp,shield,coins,bonus,armor,boss]=effects[kind];
  s.hp=Math.min(5,s.hp+hp);s.shield=Math.min(3,s.shield+shield);s.coins+=coins;
  s.bonus+=bonus;s.armor+=armor;s.boss=Math.max(1,s.boss-boss);
  return [hp&&'+'+hp+' ♥',shield&&'+'+shield+' щит',coins&&'+'+coins+' монет',bonus&&'+'+bonus+' п.п. к шансу',armor&&'+'+armor+' п.п. к остатку',boss&&'−'+boss+' боссу'].filter(Boolean).join(' · ');
}
export function findLoot(s,m){
  const mode=m%3;
  const lane=Math.floor(m/3),n=s.map[s.turn*2+1];
  return lane&&n>=1800&&n<4000&&s.bag.length?(s.bag[0]+20)%60:(s.map[17+s.turn]+lane*13+mode*7)%60;
}
export function advance(s,m,roll){
  if(!Number.isInteger(m)||m<0||s.phase!=='PLAYING')throw Error('move');
  if(m===15||m===16){
    const who=visitor(s),index=who*2+m-15;
    if(who<0||bargain(s,index))throw Error('visitor');
    const [cost,,hp,shield,bonus,armor,boss]=deals[index];
    s.coins-=cost;s.hp=Math.min(5,s.hp+hp);s.shield=Math.min(3,s.shield+shield);
    s.bonus+=bonus;s.armor+=armor;s.boss=Math.max(1,s.boss-boss);s.met=s.turn;return;
  }
  if(m===14&&s.turn===4&&!s.safe&&s.units>=20000){
    s.safe=Math.floor(s.units/20000);s.units-=s.safe*10000;s.ceiling-=s.safe*10000;return;
  }
  if(m===9&&s.turn>0&&s.turn<8){s.phase='CASHED';return}
  if(m>=6&&m<=8&&[2,5].includes(s.turn)&&!s.bought&&s.bag.length<4){
    const id=shop(s,m-6);
    if(s.bag.includes(id)||s.coins<price(id))throw Error('price');
    s.coins-=price(id);s.bag.push(id);s.bought=true;return;
  }
  if(m>=10&&m<=13||m>=20&&m<=35){
    const i=m<20?m-10:Math.floor((m-20)/4), j=m<20?-1:m%4, a=s.bag[i];
    if(a==null||i===j||j>=0&&s.bag[j]%20!==a%20)throw Error('bag');
    s.bag=s.bag.filter((_,k)=>k!==i&&k!==j);
    use(s,j<0?a%12:a%20%12,j<0?1+Math.floor(a/12):6+Math.floor(a%20/12));return;
  }
  if(m>5||s.turn>=8&&m>2||roll==null)throw Error('route');
  const {chance,win,lose,id,mode}=odds(s,m),hit=roll<chance*100;
  s.units=hit?win:lose;
  if(hit){
    s.coins+=10+10*mode;
    if(s.turn>=8)s.boss=Math.max(0,s.boss-[25,35,50][mode]);
    else {
      const loot=findLoot(s,m);
      if(s.bag.length<4&&!s.bag.includes(loot))s.bag.push(loot);else s.coins+=15;
      if([0,4].includes(id%5))s.hp=Math.min(5,s.hp+1);
      if(id%5===1)s.coins+=30;
      if(id%5===2)s.shield=Math.min(3,s.shield+1);
      if(id%5===3)s.boss=Math.max(1,s.boss-8);
      if(id%5===4)s.coins+=10;
    }
  }else if(s.shield)s.shield--;else s.hp--;
  s.turn++;s.bought=false;s.bonus=s.armor=0;
  s.phase=!s.hp||s.units<10000?'LOST':s.units===s.ceiling?'JACKPOT':!s.boss?'WON':'PLAYING';
}
export async function verify(r,secret,actions){
  const random=await fairInts(secret,r.client_seed,r.nonce,Array(72).fill(10000));
  const s=start(r.request.zone,Number(r.bet_total),random.slice(0,36));
  if(r.state.rules==null)delete s.rules;
  const checks=[['Карта и маршрут из сидов',JSON.stringify(s.map)===JSON.stringify(r.state.map)]];
  try{
    if(actions[0]?.action!=='start')throw Error('start');
    for(const a of actions.slice(1))advance(s,a.payload.move,random[36+s.turn]);
    checks.push(['Выборы, инвентарь и исход',Object.keys(s).every(k=>JSON.stringify(s[k])===JSON.stringify(r.state[k]))],
      ['Расчёт выплаты · '+amount(s)+' ЛК',s.phase!=='PLAYING'&&amount(s)===Number(r.payout)]);
  }catch{checks.push(['Последовательность действий',false])}
  return checks;
}
