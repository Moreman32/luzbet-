import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createDB} from './local-db.mjs';
import {player,value,check} from './fixtures.mjs';

test('polar games: validation, replay, ledger and payouts',async t=>{
 const db=await createDB();
 t.after(()=>db.close());
 await player(db,100000);
 const play=(g,p,k=randomUUID(),bet=101)=>value(db,'select public.rpc_polar_play($1,$2,$3,$4)',[g,bet,p,k]);
 for(const [game,plans] of [['radar',[[8,1],[1,0],[1,8],[null,1],[],[1,2,3]]],['polar',[[0,1],[1,null,3],[-1,0,2],[5,1,1]]],['dice',[[1,1]]]]){
   for(const p of plans) assert.equal((await play(game,p)).ok,false);
 }
 for(const bet of [9,5001]) assert.equal((await play('radar',[0,1],randomUUID(),bet)).ok,false);
 const finish=(id,pool,k=randomUUID())=>value(db,'select public.rpc_polar_finish($1,$2,$3)',[id,pool,k]);
 const key=randomUUID();
 assert.ok((await play('polar',[0,0,1],key)).ok);
 assert.ok((await play('polar',[0,0,1],key)).replayed);
 assert.equal((await play('polar',[1,1,2],key)).ok,false);
 const active=(await play('polar',[0,0,1],key)).round;
 assert.equal(active.state.draws.length,1);
 assert.equal((await play('polar',[0,1,2])).ok,false);
 assert.equal((await value(db,'select public.rpc_rotate_seed()')).ok,false);
 const available=[0,1,2,3,4].filter(i=>i!==active.state.draws[0]);
 for(const bad of [[0],[1,1],[0,9],[active.state.draws[0],available[0]]]) assert.equal((await finish(active.id,bad)).ok,false);
 const fk=randomUUID();
 const bank=await finish(active.id,available,fk);
 assert.equal(bank.round.payout,Math.floor(101*active.state.rates.reduce((a,b)=>a+b)/400));
 assert.ok((await finish(active.id,available,fk)).replayed);
 assert.equal((await finish(active.id,[])).ok,false);
 assert.equal(await value(db,'select count(*)::int from public.casino_rounds'),1);
 await db.exec(`create or replace function private.fair_ints(p_server_seed text,p_client_seed text,p_nonce bigint,p_moduli int[])
 returns int[] language sql stable set search_path='' as $$select current_setting('fixture.draw')::int[]$$`);
 const force = draws=>value(db,"select set_config('fixture.draw',$1,false)",['{'+draws.join(',')+'}']);
 for(const [width,rates] of [[1,[0,200,700,5564]],[2,[0,100,300,808]],[3,[7,51,180,482]],[4,[0,45,114,299]],
   [5,[2,31,93,196]],[6,[7,20,85,138]],[7,[6,8,73,113]]]){
   for(let h=0;h<=3;h++){
     await force([0,1,2].map(i=>i<h?(6+width)%8:(7+width)%8));
     const {round:r}=await play('radar',[7,width]);
     assert.equal(r.state.hits,h);
     assert.equal(r.payout,Math.floor(101*rates[h]/100));
   }
   assert.equal(rates.reduce((s,v,i)=>s+v*[1,3,3,1][i]*width**i*(8-width)**(3-i),0),97*512);
 }
 for(const [plan,expected] of [[[1,1,1],966],[[0,1,1],969],[[0,1,2],970]]){
   let total=0;
   for(let a=0;a<5;a++)for(let b=a+1;b<5;b++){
     await force([b,a]);
     const {round:start}=await play('polar',plan,randomUUID(),100);
     const r=start.status==='active'?(await finish(start.id,[])).round:start;
     assert.equal(r.state.hits,plan.filter(i=>i!==a&&i!==b).length);
     total+=r.payout;
   }
   assert.equal(total,expected);
 }
 for(const second of [0,1,2,3]){
   await force([1,second]);
   const {round:r}=await play('polar',[0,1,2],randomUUID(),1000);
   assert.deepEqual(r.state.rates,[0,null,0,105,105]);
   const done=(await finish(r.id,[0,3])).round;
   assert.equal(done.payout,[525,0,525,1050][second]);
 }
 await check(db);
});
