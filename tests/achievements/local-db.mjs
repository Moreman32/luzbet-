// Real historical schema and ledger; only external Supabase/cron/network services are fixtures.
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { citext } from '@electric-sql/pglite/contrib/citext';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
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
    create function cron.alter_job(bigint, schedule text default null, command text default null)
      returns void language sql as $$update cron.job j set schedule=coalesce($2,j.schedule),command=coalesce($3,j.command) where jobid=$1$$;
    create function cron.unschedule(text) returns boolean language sql as $$select true$$;
    alter table cron.job add column jobname text, add column username text default current_user;
    create or replace function cron.schedule(text,text,text) returns bigint language sql as
      $$insert into cron.job(jobname,schedule,command) values ($1,$2,$3) returning jobid$$;
    create table cron.job_run_details(jobid bigint, runid bigint, start_time timestamptz, end_time timestamptz, status text, return_message text);
    create table auth.sessions(id uuid primary key, user_id uuid, not_after timestamptz);
    create table public.advent_2026_gifts(user_id uuid, day date, title text, description text);
    create table public.advent_2026_openings(user_id uuid, day date, opened_at timestamptz);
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
