// Fixed script to compare the original Paphos rules and the starter route.
import {start,advance,amount} from '../../assets/js/trip/engine.mjs';
for(const rules of [1,2]){
 let seed=670017;
 const rand=()=>{
   seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
   return Math.floor((seed>>>0)/4294967296*10000);
 };
 let profit=0,loss=0,total=0,zero=0;
 const runs=20000,bet=100;
 for(let i=0;i<runs;i++){
   const s=start(0,bet,Array.from({length:36},rand));
   if(rules===1)delete s.rules;
   while(s.phase==='PLAYING'){
     if(s.bag.length)advance(s,10);
     advance(s,0,rand());
   }
   const v=amount(s);
   total+=v;profit+=v>bet;loss+=v<bet;zero+=v===0;
 }
 console.log({rules,runs,profit,loss,zero,averagePayout:total/runs});
}
