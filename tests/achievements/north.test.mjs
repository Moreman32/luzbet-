import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {createDB} from './local-db.mjs';
import {player,value,check,q} from './fixtures.mjs';

test('Northern station: historical rounds, plan secrets, achievements and hourly tasks',async t=>{
 const dir='supabase/migrations/';
 const file=(await readdir(dir)).find(f=>f.endsWith('_northern_rewards.sql'));
 const db=await createDB(file);
 t.after(()=>db.close());
 const u=await player(db,100000);
 const play=(game,plan,key=randomUUID())=>value(db,'select public.rpc_polar_play($1,100,$2,$3)',[game,plan,key]);
 const finish=(id,pool)=>value(db,'select public.rpc_polar_finish($1,$2,$3)',[id,pool,randomUUID()]);
 const count=()=>value(db,"select count(*) from egg_finds where user_id=$1 and egg_id like 'north_%'",[u]);
 const key=randomUUID();
 await play('radar',[0,1],key);
 await db.exec(await readFile(dir+file,'utf8'));
 assert.equal(await count(),1);
 assert.ok((await play('radar',[0,1],key)).replayed);
 assert.equal((await check(db)).new.filter(a=>a.id==='radar_start').length,1);
 await db.exec(`create or replace function private.fair_ints(p_server_seed text,p_client_seed text,p_nonce bigint,p_moduli int[])
 returns int[] language sql stable set search_path='' as $$select case when cardinality(p_moduli)=3 then array[0,0,0] else array[4,3] end$$`);
 for(const p of [[0,1],[7,2],[2,4],[4,1],[6,2]]) await play('radar',p);
 assert.equal(await count(),5);
 const active=(await play('polar',[0,2,4])).round;
 assert.equal(await count(),5);
 assert.equal((await check(db)).new.some(a=>a.id==='polar_start'),false);
 await finish(active.id,[0,1,2,3]);
 const bank=await check(db);
 assert.ok(bank.new.some(a=>a.id==='polar_bank'));
 assert.ok(!bank.new.some(a=>a.id==='polar_cargo'));
 for(const p of [[0,4,0],[2,2,2],[2,1,0],[1,3,1],[1,3,1]]){
   const r=(await play('polar',p)).round;
   await finish(r.id,[0,1]);
 }
 assert.equal(await count(),10);
 const final=await check(db);
 assert.equal(final.list.filter(a=>/^(radar|polar)_/.test(a.id)&&a.earnedAt).length,8);
 assert.equal(final.list.find(a=>a.id==='all_games').goal,12);
 assert.equal(final.list.find(a=>a.id==='all_games').progress,2);
 assert.equal((await check(db)).new.length,0);
 assert.equal((await value(db,'select public.rpc_egg_hunt()')).items.filter(x=>x.id.startsWith('north_')&&x.mine).length,10);
 assert.equal(await value(db,"select count(*) from tv_challenge_templates where enabled and game_slug in ('radar','polar')"),4);
 await q(db,`insert into tv_challenges(template_id,hour_start,ends_at,title,game_slug,min_mult,min_net,min_bet,reward)
 select id,date_trunc('hour',now()),date_trunc('hour',now())+interval '1 hour',title,game_slug,min_mult,min_net,min_bet,reward
 from tv_challenge_templates where id='radar_x7'`);
 await play('radar',[1,1]);
 assert.equal(await value(db,"select winner_id from tv_challenges where template_id='radar_x7'"),null);
 await play('radar',[0,1]);
 assert.equal(await value(db,"select winner_id from tv_challenges where template_id='radar_x7'"),u);
});
