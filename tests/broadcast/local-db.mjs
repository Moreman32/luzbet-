// Run with PGLITE_MODULE=/absolute/path/to/@electric-sql/pglite/dist/index.js node --test ...
// PostgreSQL runtime is real; external editorial/privacy/statistics boundaries are fixtures.
import {readFile} from 'node:fs/promises';
export async function createDB(){
 const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');const db=new PGlite();
 await db.exec(`create schema auth;create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);create function auth.jwt() returns jsonb language sql as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;create schema private;create schema extensions;create schema cron;
 create role anon;create role authenticated;create role service_role;
 create function extensions.digest(text,text) returns bytea language sql as $$select decode(md5($1),'hex')$$;
 create function extensions.gen_random_bytes(int) returns bytea language sql as $$select decode(md5(random()::text)||md5(random()::text),'hex')$$;
 create function cron.schedule(text,text,text) returns bigint language sql as $$select 1::bigint$$;
 create table public.profiles(id uuid primary key default gen_random_uuid(),role text,status text);
 insert into public.profiles values('00000000-0000-0000-0000-000000000001','owner','active');
 create function private.require_staff(text) returns public.profiles language plpgsql as $$declare a public.profiles;begin select * into a from public.profiles where id=nullif(current_setting('test.actor',true),'')::uuid and status='active';if a.id is null then raise insufficient_privilege;end if;if a.role not in ('admin','owner') or ($1='owner' and a.role<>'owner') then raise insufficient_privilege;end if;return a;end$$;
 create table public.tv_office_viewers(user_id uuid,enabled boolean);
 create function private.caller() returns public.profiles language plpgsql as $$declare a public.profiles;begin select * into a from public.profiles where id=nullif(current_setting('test.actor',true),'')::uuid and status='active';if a.id is null then raise exception 'not_authenticated';end if;return a;end$$;
 create table public.tv_universe_nodes(id uuid primary key default gen_random_uuid(),kind text,status text,approval text,visibility text,version int default 1,data jsonb default '{}');
 create table public.tv_ai_generation_jobs(id uuid primary key default gen_random_uuid(),status text,script jsonb,snapshot jsonb);
 create table public.tv_editorial_settings(id boolean primary key,publication_enabled boolean);insert into public.tv_editorial_settings values(true,false);
 create table public.casino_rounds(id uuid primary key,status text,payout numeric,bet_total numeric);
 create table public.tv_events(id bigint generated always as identity primary key,event_key text,kind text,source_type text,source_id text,priority int,occurred_at timestamptz,status text,payload jsonb);
 create table public.tv_editorial_plans(id uuid primary key default gen_random_uuid(),created_by uuid default '00000000-0000-0000-0000-000000000001',status text,reason text,dry_run boolean default false,audience text default 'public',expires_at timestamptz default now()+interval '24 hours',priority int default 30,created_at timestamptz default now(),generation_id uuid,source text,topic_id uuid,source_version int,arc_id uuid,arc_version int,broadcast_until timestamptz,broadcast_token uuid,format_id uuid,editorial_item_id bigint,aired_at timestamptz,checks jsonb default '{"valid":true}');
 create table public.tv_universe_story_memory(id uuid default gen_random_uuid(),request_key uuid unique,title text,summary text,format_id uuid,editorial_item_id bigint,audience text,classification text,created_by uuid);
 create table public.tv_universe_joke_history(story_id uuid,text text,normalized text,fingerprint text);
 create function private.tv_editorial_lock() returns void language plpgsql as $$begin perform pg_advisory_xact_lock(14);end$$;
 create function private.tv_ai_valid_script(jsonb,jsonb) returns boolean language sql as $$select $1 is not null and $1 ? 'body'$$;
 create function private.tv_universe_detect_mentions(text) returns uuid[] language sql as $$select '{}'::uuid[]$$;
 create function private.tv_universe_check(jsonb) returns jsonb language sql as $$select '{"allowed":true}'::jsonb$$;
 create function private.tv_universe_normalize(text) returns text language sql as $$select lower($1)$$;
 create function private.tv_editorial_notice(text,text) returns void language plpgsql as $$begin end$$;
 create function private.tv_editorial_plan_cost(uuid) returns numeric language sql as $$select 0::numeric$$;
 create function public.tv_stats_participants_v2(uuid) returns jsonb language sql as $$select null::jsonb$$;
 create function public.tv_stats_snapshot_v2() returns jsonb language sql as $$select '{"version":2}'::jsonb$$;
 create function public.tv_office_replays(uuid) returns jsonb language sql as $$select '[]'::jsonb$$;
 create function private.tv_editorial_fallback(uuid,jsonb) returns jsonb language sql as $$select '{"skipped":"no_fallback_dashboard_preferred"}'::jsonb$$;
 `);
 const old=await readFile(new URL('../../supabase/migrations/20261129170027_editorial_broadcast_contract.sql',import.meta.url),'utf8');
 await db.exec(old.split('-- A random scheduler credential')[0]);
 await db.exec(await readFile(new URL('../../supabase/migrations/20261129210840_broadcast_engine_v2.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL('../../supabase/migrations/20261129211448_broadcast_office_runtime.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL('../../supabase/migrations/20261129212141_broadcast_display_guards.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL('../../supabase/migrations/20261129212306_broadcast_dashboard_rotation.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL('../../supabase/migrations/20261129212450_broadcast_cursor_commands.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL('../../supabase/migrations/20261129212802_broadcast_preserve_reading_hold.sql',import.meta.url),'utf8'));
 await db.exec(`select set_config('test.actor','00000000-0000-0000-0000-000000000001',false)`);
 return db;
}
