import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createDB} from './local-db.mjs';
test('public TV starts without a device; projection and admin access remain restricted',async()=>{
 const db=await createDB();try{
 await db.exec(await readFile(new URL('../../supabase/migrations/20261129225030_public_tv_autostart.sql',import.meta.url),'utf8'));
 const scalar=async sql=>Object.values((await db.query(sql)).rows[0])[0];
 await db.exec(`update tv_broadcast_channel set enabled=true,free_enabled=true,owner_id='00000000-0000-0000-0000-000000000001',settings=jsonb_set(settings,'{weekdays}','[]');`);
 // Fixture a public ready story; no trusted devices and outside the work window.
 await db.exec(`create or replace function private.tv_broadcast_safe(plan uuid) returns boolean language sql as $$select true$$;
 create or replace function public.rpc_tv_editorial_broadcast(p_action text,p jsonb default '{}') returns jsonb language sql as $$select '{"id":"00000000-0000-0000-0000-000000000099","token":"private-lease","script":{"headline":"Public news","body":"Public story","program":"news","private_context":"secret"}}'::jsonb$$;
 insert into tv_editorial_plans(id,status,broadcast_until) values('00000000-0000-0000-0000-000000000099','scheduled',now()+interval '20 minutes');
 update tv_broadcast_channel set current=jsonb_build_object('id',gen_random_uuid(),'kind','dashboard','started_at',now()-interval '1 hour','ends_at',now()-interval '1 minute','duration',600);`);
 const v=await scalar('select public.rpc_tv_broadcast_snapshot()');assert.equal(v.current.kind,'news');assert.equal(v.current.script.headline,'Public news');assert.ok(!JSON.stringify(v).includes('private-lease'));assert.ok(!JSON.stringify(v).includes('secret'));
 await db.exec(`update tv_broadcast_channel set current=jsonb_build_object('id',gen_random_uuid(),'kind','news','duration',600,'started_at',now()-interval '11 minutes','ends_at',now()-interval '1 minute');`);
 assert.equal((await scalar('select public.rpc_tv_broadcast_snapshot()')).current.kind,'dashboard');
 assert.equal(await scalar("select has_function_privilege('anon','public.rpc_tv_broadcast_snapshot()','execute')"),false);
 assert.equal(await scalar("select has_table_privilege('anon','tv_broadcast_channel','select')"),false);
 await db.exec(`select set_config('test.actor','',false)`);await assert.rejects(db.query(`select public.rpc_tv_broadcast('list','{}')`));
 }finally{await db.close()}
});
