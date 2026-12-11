import {start,advance,amount} from '../../assets/js/trip/engine.mjs';
let seed=670017;
const random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return Math.floor((seed>>>0)/4294967296*10000)};
for(let z=0;z<5;z++)for(const style of ['quick','safe','mixed','bold']){
 let payout=0,lost=0,jackpot=0,steps=0,win=0;
 const n=100000;
 for(let i=0;i<n;i++){
  const s=start(z,100,Array.from({length:36},random));
  while(s.phase==='PLAYING'){
   if(style==='quick'&&s.turn){advance(s,9);break}
   if(s.bag.length&&(style==='safe'||style==='mixed'))advance(s,10);
   if(s.turn===4&&style==='mixed'&&s.units>=20000)advance(s,14);
   const lane=s.turn>=8?0:random()%2;
   advance(s,3*lane+(style==='bold'?2:style==='mixed'?random()%3:0),random());
  }
  payout+=amount(s);lost+=amount(s)===0;jackpot+=s.phase==='JACKPOT';steps+=s.turn;win+=amount(s)>100;
 }
 console.log(z,style,(payout/n).toFixed(2),win,lost,jackpot,(steps/n).toFixed(2));
}
