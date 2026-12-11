// Real historical schema and ledger; only external Supabase/cron/network services are fixtures.
import { readFile, readdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
const runtime = process.env.SHOP_PGLITE_DIR;
if (!runtime) throw Error('Provide SHOP_PGLITE_DIR pointing to @electric-sql/pglite 0.6.3');
const lib = name => import(pathToFileURL(join(runtime,'dist',name)).href);
const {PGlite}=await lib('index.js');
const {citext}=await lib('contrib/citext.js');
const {pgcrypto}=await lib('contrib/pgcrypto.js');
const protectedFunctions = `select p.oid::regprocedure::text as name,md5(pg_get_functiondef(p.oid)) hash
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where
 (n.nspname='public' and p.proname ~ '^rpc_(blackjack|bj|crash|mines|hl|higher_lower|dice|slots|horse|plinko|roulette)') or
 (n.nspname='private' and p.proname in ('post_tx','round_public','fair_ints','guard_wallet_write','guard_round_update','guard_seed_update')) order by 1`;
const migrations = new URL('../../supabase/migrations/', import.meta.url);
const file = (p) => readFile(new URL('../../'+p, import.meta.url), 'utf8');
const migration = (n) => readFile(new URL(n, migrations), 'utf8');
export async function createDB(stopBefore = '99999999999999') {
 const db = new PGlite({ extensions: { citext, pgcrypto } });
  await db.exec(await file("tests/local/bootstrap_supabase_like.sql"));
  // Sandbox substitutes only for Supabase platform services and tables created outside Git.
  await db.exec(`
    create function cron.unschedule(text) returns boolean language sql as $$select true$$;
    alter table cron.job add column jobname text;
    create table cron.job_run_details(jobid bigint, runid bigint, start_time timestamptz, end_time timestamptz, status text, return_message text);
    create table auth.sessions(id uuid primary key, user_id uuid, not_after timestamptz);
    create table public.advent_2026_gifts(user_id uuid, day date, title text, description text);
    create table public.advent_2026_openings(user_id uuid, day date);
    create table public.advent_2026_members(user_id uuid, name text);
    create schema backup_20261201;
    create table backup_20261201.advent_2026_gifts(title text, description text);
    create schema vault;
    create table vault.decrypted_secrets(name text, decrypted_secret text);
    create function vault.create_secret(text,text,text default '') returns uuid language sql as
      $$insert into vault.decrypted_secrets values($2,$1) returning gen_random_uuid()$$;
    create schema net;
    create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}',
      timeout_milliseconds int default 1000) returns bigint language sql as $$select 1::bigint$$;
    create publication supabase_realtime;
  `);
  for (const name of (await readdir(migrations)).filter((name) => name.endsWith(".sql") && name < stopBefore).sort()) {
    // The Saturday-only host-bet function was deployed outside Git. The regular
    // host-bet function, ledger and broadcast scheduler are applied and exercised.
    if (name === "20261205080000_tv_saturday_special_net.sql") continue;
    if (name === "20261128140628_tv_dashboard_v2.sql") {
      await db.exec(`
        create schema if not exists legacy_20260925;
        create table if not exists legacy_20260925.casino_events(
          id bigint, round_id text, code text, meta jsonb, event_type text, game text, created_at timestamptz);
        create table if not exists legacy_20260925.participants(id bigint, code text);
      `);
    }
    let sql = await migration(name);
    if (name === "20261203151000_tv_hostbet_round_id.sql")
      sql = sql.replace(", 'private.tv_hostbet_special(timestamptz)'::regprocedure", "");
    if(name.endsWith('_ach_eggs_3.sql')) db.awardsProtectedBefore=(await db.query(protectedFunctions)).rows;
    try { await db.exec(sql); }
    catch (error) { throw new Error(name + ": " + error.message, { cause: error }); }
  }
 db.awardsProtectedAfter=(await db.query(protectedFunctions)).rows;
 return db;
}

const release=(await readdir(migrations)).find(n=>n.endsWith('_performance.sql'));
const db = await createDB(release.slice(0,14));
try {

 console.log("loaded");
 await db.exec('begin');
 await db.exec(await file('tests/perf/fixture.sql'));
 const one=async sql=>(await db.query(sql)).rows[0];
 const state="select private.ach_state('00000000-0000-0000-0000-000000000001') as v";
 const before=await one(state);
 const rpc="select public.rpc_achievements_check() as result";
 async function compare(tag) {
   await db.exec('savepoint bench');
   await one(rpc);
   await one(rpc);
   const times=[];
   for(let i=0;i<5;i++){
     await db.exec('select pg_temp.rounds(1)');
     const t=performance.now();
     await one(rpc);
     times.push(Math.round(performance.now()-t));
     if(tag==='after') assert.deepEqual(await one(state),await one(state.replace('ach_state','ach_state_pre_perf')));
   }
   console.log(tag,'full RPC after one more round ms',times);
   await db.exec('rollback to bench; release bench');
 }
 await compare('before');
 const bench=async()=>{let t=performance.now();for(let i=0;i<5;i++)await one(state);return Math.round((performance.now()-t)/5)};
 console.log('before ms',await bench());
 const defs="select md5(pg_get_functiondef('private.ach_state(uuid)'::regprocedure)) a, md5(pg_get_functiondef('public.tv_office_replays(uuid)'::regprocedure)) t";
 const original=await one(defs);
 await db.exec(await migration(release));
 assert.deepEqual(await one(state),before);
 console.log('after ms',await bench());
 await compare('after');
 const summary=await one("select public.rpc_year_certificate() c");
 assert.equal(summary.c.rounds,4100);
 console.log('certificate JSON bytes',Buffer.byteLength(JSON.stringify(summary.c)));
 await db.exec(await file('tests/perf/check.sql'));
 await db.exec(`select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000001","aal":"aal2"}',true)`);
 await db.exec('select pg_temp.rounds(16000)');
 assert.equal((await one("select public.rpc_year_certificate() c")).c.rounds,20103);
 assert.deepEqual(await one(state),await one(state.replace('ach_state','ach_state_pre_perf')));

 assert.deepEqual((await db.query(protectedFunctions)).rows,db.awardsProtectedAfter);
 const snapshot=`select (select count(*) from public.casino_rounds) rounds,
 (select count(*) from public.wallet_transactions) tx,
 (select jsonb_agg(w order by user_id) from public.wallets w) wallets`;
 const saved=await one(snapshot), expected=await one(state);
 await db.exec(await file('tests/perf/rollback.sql'));
 assert.deepEqual(await one(defs),original);
 assert.deepEqual(await one(snapshot),saved);
 assert.deepEqual(await one(state),expected);
 await db.exec('select pg_temp.rounds(1)');
 await one(rpc);
 assert.equal((await one(snapshot)).rounds,20104);
 await db.exec(await migration(release));
 assert.deepEqual(await one(state),await one(state.replace('ach_state','ach_state_pre_perf')));
 console.log('OK rollback and reapply');
} catch(e){console.error(e.message,e.where,e.detail,e.position);process.exitCode=1}
finally { await db.exec('rollback');await db.close() }
