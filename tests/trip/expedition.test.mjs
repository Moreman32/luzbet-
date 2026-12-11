import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createDB} from '../achievements/local-db.mjs';
import {player,value,q,actor,check} from '../achievements/fixtures.mjs';
import {verify,odds,advance,start} from '../../assets/js/trip/engine.mjs';

test('Expedition: wallet, replay, recovery, stale and foreign moves, achievement ledger',async()=>{
 const db=await createDB();
 try {
  await db.exec('begin');
  const other=await player(db),uid=await player(db,100000);
  const open=(z,key=randomUUID())=>value(db,'select public.rpc_trip_start(100,$1,$2)',[z,key]);
  const step=(r,m,key=randomUUID())=>value(db,'select public.rpc_trip_move($1,$2,$3,$4)',[r.id,r.state.log.length,m,key]);
  assert.equal((await open(6)).ok,false);
  for(let i=0;i<15;i++){
   const k=randomUUID();
   let r=(await open(i%5,k)).round;
   assert.equal((await open(i%5,k)).round.id,r.id);
   assert.equal((await open(1)).ok,false);
   assert.equal((await step(r,9)).ok,false);
   assert.equal((await step(r,10)).ok,false);
   await actor(db,other); assert.equal((await step(r,0)).ok,false); await actor(db,uid);
   const first=r;
   assert.equal((await value(db,"select public.rpc_rotate_seed(null)")).ok,false);
   while(r.status==='active'){
    const s=r.state;
    const m=i===1&&s.turn===1&&s.met!==1?15:s.turn===4&&s.units>=20000&&!s.safe?14:i===0&&s.turn?9:s.bag.length>=2?10:s.turn>=8?0:(i+s.turn)%6;
    const key=randomUUID();
    let next=await step(r,m,key);
    assert.ok(next.ok,JSON.stringify(next));
    assert.equal((await step(r,m,key)).replayed,true);
    assert.equal((await step(r,(m+1)%3,key)).ok,false);
    assert.equal((await step(r,m)).ok,false);
    if(!s.turn)assert.equal((await value(db,'select public.rpc_me()')).activeRounds[0]?.id,r.id);
    r=next.round;
   }
   const row=await value(db,'select to_jsonb(x) from casino_rounds x where id=$1',[r.id]);
   const secret=await value(db,'select private.secret_of($1)',[r.seedId]);
   const actions=await q(db,'select action,payload from casino_actions where round_id=$1 order by seq',[r.id]);
   const checks=await verify(row,secret,actions);
   assert.ok(checks.every(c=>c[1]),JSON.stringify(checks));
   assert.equal(r.balance,first.balance+r.payout);
   assert.equal((await value(db,'select public.rpc_trip_book()')).book.runs,i+1);
  }
  const rewards=await check(db);
  for(let id=0;id<6;id++)for(const turn of [1,3,6])for(const move of [15,16]){
   const s={...start(2,100,Array(36).fill(id)),turn,log:[],coins:50};
   const js=structuredClone(s);
   advance(js,move);
   const sql=await value(db,'select private.trip_next($1,$2,null)',[s,move]);
   for(const k of Object.keys(s).filter(k=>k!=='log'))assert.deepEqual(sql[k],js[k],k);
   assert.equal(await value(db,'select private.trip_next($1,$2,null)',[sql,move]),null);
   assert.equal(await value(db,'select private.trip_next($1,$2,null)',[{...s,coins:0},move]),null);
   assert.equal(await value(db,'select private.trip_next($1,$2,null)',[{...s,turn:5},move]),null);
  }
  assert.equal(rewards.list.filter(x=>x.id.startsWith('trip_')).length,46);
  assert.ok(rewards.new.some(x=>x.id==='trip_runs_1'));
  assert.equal((await check(db)).new.length,0);
  assert.equal(await value(db,"select has_function_privilege('anon','public.rpc_trip_book()','execute')"),false);
  for(let i=0;i<60;i++){
    const s={...start(i%5,5000,Array(36).fill(2100+i)),turn:2,coins:100,log:[],bag:[i,(i+20)%60]};
    for(const m of [10,21,6,7,8,0,1,2,3,4,5]){
      const clone=structuredClone(s);
      try{advance(clone,m,i*151)}catch{continue}
      const actual=await value(db,'select private.trip_next($1,$2,$3)',[s,m,i*151]);
      for(const k of Object.keys(s).filter(k=>k!=='log'))assert.deepEqual(actual[k],clone[k],k+' / '+m);
    }
  }
 }finally{await db.exec('rollback');await db.close()}
});
test('All route prices have bounded conditional expectation including shields and cap',()=>{
 for(let z=0;z<5;z++)for(let n=0;n<100;n++)for(const hp of [1,3])for(const bonus of [0,20,50])for(let m=0;m<6;m++){
  const s={...start(z,5000,Array(36).fill(100*n)),hp,bonus,armor:n,units:n%2?5000*10000*[5,20,100,500,1000][z]-n:48500000};
  const {win,lose,chance}=odds(s,m);
  assert.ok(win*chance+lose*(100-chance)<=s.units*100);
 }
});

test('Full catalogue and unique forks, including maps with excess secret draws',async()=>{
 const {cards,secrets,bosses,all,items,recipes,relics}=await import('../../assets/js/trip/content.mjs');
 assert.deepEqual([cards,secrets,bosses,items,recipes,relics].map(x=>x.length),[100,15,10,60,20,15]);
 assert.equal(new Set(all.map(x=>x[0])).size,125);
 assert.ok(all.every(x=>x.length===5&&x.every(Boolean)));
 for(let z=0;z<5;z++)for(const n of [0,799,1713,5200,9999]){
  const s=start(z,100,Array(36).fill(n));
  assert.equal(new Set(s.route).size,16);
  assert.ok(s.route.every(i=>i<100?Math.floor(i/20)===z:Math.floor((i-100)/3)===z));
 }
});
test('Hotel reserve survives defeat, jackpot stops play, a boss prevents cash-out',()=>{
 const s={...start(2,100,Array(36).fill(2300)),turn:4,hp:1};
 advance(s,14);
 assert.equal(s.safe,48);
 assert.throws(()=>advance(s,14));
 advance(s,0,9999);
 assert.equal(s.phase,'LOST');
 assert.equal(s.safe,48);
 const j=start(4,5000,Array(36).fill(9000));
 j.units=j.ceiling-1;
 assert.equal(odds(j,2).chance,99);
 advance(j,2,0);
 assert.equal(j.phase,'JACKPOT');
 assert.equal(j.units,50000000000);
 assert.throws(()=>advance(j,9));
 const b={...start(3,10,Array(36).fill(999)),turn:8};
 assert.throws(()=>advance(b,9));
 assert.throws(()=>advance(b,3,100));
 advance(b,2,0);advance(b,2,0);
 assert.equal(b.phase,'WON');
});
test('Every encounter has its own outcome pair and every item has an icon',async()=>{
 const {endings,symbols,encounters,stunts}=await import('../../assets/js/trip/stories.mjs');
 assert.equal(endings.length,125);
 assert.ok(endings.every(row=>row.length===3&&row.every(Boolean)));
 assert.equal(new Set(endings.flatMap(x=>x.slice(1))).size,250);
 assert.equal(new Set(stunts).size,125);
 assert.equal(symbols.length,60);
 assert.equal(encounters.length,6);
});

test('Paphos starter rules keep legacy odds and the other destinations intact',()=>{
 for(let z=0;z<5;z++)for(let m=0;m<6;m++){
  const s=start(z,100,Array(36).fill(2100)),old={...s};
  delete old.rules;
  const now=odds(s,m),prev=odds(old,m);
  if(z){assert.deepEqual(now,prev);continue}
  assert.equal(prev.keep,45+prev.id%4*5);
  assert.equal(now.keep,68+now.id%4*3);
  assert.ok(now.chance>prev.chance);
  assert.equal(odds({...s,hp:1},m).lose,0);
 }
});
