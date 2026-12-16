import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createDB} from './local-db.mjs';
import {player,value,round,q} from './fixtures.mjs';

test('hourly rotation, retired game and single settlement',async t=>{
 const db=await createDB('20261216160000');
 t.after(()=>db.close());
 const u=await player(db);
 const start=id=>q(db,`insert into tv_challenges(template_id,hour_start,ends_at,title,game_slug,min_mult,min_net,min_bet,reward)
 select id,date_trunc('hour',now()),date_trunc('hour',now())+interval '1 hour',title,game_slug,min_mult,min_net,min_bet,reward
 from tv_challenge_templates where id=$1`,[id]);
 await start('slots15');
 await db.exec(await readFile('supabase/migrations/20261216160000_hourly_refresh.sql','utf8'));
 assert.equal(await value(db,'select count(*) from tv_challenges'),0);
 assert.equal(await value(db,'select count(*) from tv_challenge_templates where enabled'),21);
 await db.exec(`update system_settings set value='true' where key='tv_challenge';
   update tv_show_settings set starts=0,ends=23,weekdays='{1,2,3,4,5,6,7}';
   do $$ begin
     for i in 1..36 loop
       perform private.tv_challenge_ensure(s,now()+i*interval '1 hour') from tv_show_settings s;
     end loop;
   end $$;`);
 assert.equal(await value(db,'select count(*) from tv_challenges'),36);
 assert.equal(await value(db,`select count(*) from tv_challenges a join tv_challenges b
   on b.hour_start>a.hour_start and (
     (b.hour_start<=a.hour_start+interval '10 hours' and a.template_id=b.template_id)
     or (b.hour_start<=a.hour_start+interval '3 hours' and a.game_slug is not distinct from b.game_slug))`),0);
 await db.exec(`delete from tv_challenges;
   update tv_challenge_templates set enabled=id in ('slots15','net_250');
   select private.tv_challenge_ensure(s,now()) from tv_show_settings s`);
 assert.equal(await value(db,'select template_id from tv_challenges'),'net_250');
 const play=(game,payout,state={})=>round(db,u,{game,payout,bet:20,state,time:new Date().toISOString()});
 await play('businka_slots',900);
 assert.equal(await value(db,"select (private.perf_delta($1,null)->>'n')::int",[u]),0);
 await play('dice',269);
 assert.equal(await value(db,'select winner_id from tv_challenges'),null);
 const first=await play('dice',270);
 await play('dice',300);
 assert.equal(await value(db,'select round_id from tv_challenges'),first);
 assert.equal(await value(db,"select count(*) from wallet_transactions where idempotency_key like 'challenge:%'"),1);
 await db.exec('delete from tv_challenges');
 await start('coins_unanimous');
 await play('coins',51,{hits:2});
 assert.equal(await value(db,'select winner_id from tv_challenges'),null);
 await play('coins',155,{hits:0});
 assert.equal(await value(db,'select winner_id from tv_challenges'),u);
});
