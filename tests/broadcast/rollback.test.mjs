import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {createDB} from './local-db.mjs';
test('emergency rollback disables TV, revokes entry points and preserves all history',async t=>{
 const db=await createDB();t.after(()=>db.close());await db.exec(`create table cron.job(jobname text);create function cron.unschedule(text) returns boolean language sql as $$select true$$;`);
 await db.exec('select private.tv_broadcast_dashboard(settings,now()) from tv_broadcast_channel');
 await db.exec(await readFile(new URL('../../supabase/rollback/broadcast_engine_v2.sql',import.meta.url),'utf8'));
 assert.equal((await db.query('select count(*)::int as n from tv_broadcast_history')).rows[0].n,1);
 assert.equal((await db.query('select enabled from tv_broadcast_channel')).rows[0].enabled,false);
 assert.equal((await db.query("select has_function_privilege('authenticated','public.rpc_tv_broadcast_connect(uuid,text)','execute') as allowed")).rows[0].allowed,false);
 assert.equal((await db.query("select count(*)::int as tables from pg_tables where schemaname='public' and tablename like 'tv_broadcast_%'")).rows[0].tables,5);
});
