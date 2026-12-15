import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createDB} from './local-db.mjs';
import {player,value,check} from './fixtures.mjs';

test('studio games settle once and unlock server rewards', async t=>{
 const db=await createDB();
 t.after(()=>db.close());
 const u=await player(db,100000);
 const play=(game,picks,key=randomUUID(),bet=100)=>value(db,'select public.rpc_studio_play($1,$2,$3,$4)',[game,bet,picks,key]);
 for(const picks of [[1,1,2],[0,2,3],[1,2],[1,2,null]]) assert.equal((await play('keno',picks)).ok,false);
 assert.equal((await play('coins',[4])).ok,false);
 assert.equal((await play('coins',[2],randomUUID(),5001)).ok,false);
 const key=randomUUID();
 const first=await play('keno',[3,1,4],key);
 assert.ok(first.egg?.fresh,JSON.stringify(first));
 assert.equal((await play('keno',[1,3,4],key)).replayed,true);
 assert.equal((await play('coins',[1],key)).ok,false);
 assert.equal((await play('keno',[3,1,4])).egg?.fresh,false);
 for(const picks of [[3,6,9],[3,5,8],[1,4,9],[2,4,8]]) assert.ok((await play('keno',picks)).egg?.fresh);
 for(let i=0;i<4;i++){
   const {round:r}=await play('coins',[i]);
   assert.equal(r.payout,r.state.hits===i?[776,258,258,776][i]:0);
 }
 assert.equal(await value(db,'select count(*)::int from public.casino_rounds where user_id=$1',[u]),10);
 await check(db);
 assert.equal(await value(db,"select count(*)::int from public.user_achievements where user_id=$1 and achievement_id in ('coins_start','coins_three','keno_start','keno_three')",[u]),4);

 // Only this disposable DB uses controlled draws to cover every payout branch.
 await db.exec(`create or replace function private.fair_ints(p_server_seed text,p_client_seed text,p_nonce bigint,p_moduli int[])
 returns int[] language sql stable set search_path='' as $$select current_setting('fixture.draw')::int[]$$`);
 const force = draws=>value(db,"select set_config('fixture.draw',$1,false)",['{'+draws.join(',')+'}']);
 await force([0,0,0]);
 for (let hits=0;hits<=3;hits++){
   const {round:r}=await play('keno',[1,2,3].slice(0,hits).concat([4,5,6].slice(hits)),randomUUID(),101);
   assert.deepEqual(r.state.draws,[1,2,3]);
   assert.equal(r.payout,[0,40,303,2848][hits]);
 }
 for(let mask=0;mask<8;mask++){
   const bits=[mask>>2,(mask>>1)&1,mask&1];
   const sum=bits.reduce((a,b)=>a+b);
   await force(bits);
   assert.equal((await play('coins',[sum])).round.payout,[776,258,258,776][sum]);
   assert.equal((await play('coins',[(sum+1)%4])).round.payout,0);
 }
 await check(db);
 assert.equal(await value(db,"select count(*)::int from public.user_achievements where user_id=$1 and achievement_id ~ '^(coins|keno)_'",[u]),6);
 assert.equal(await value(db,"select count(*)::int from public.egg_finds where user_id=$1 and egg_id like 'studio_%'",[u]),10);
});
