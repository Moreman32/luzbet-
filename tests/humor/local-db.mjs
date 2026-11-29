// Real stage-15 PostgreSQL migration + existing broadcast migrations.
// The pre-existing editorial/AI quoting boundary is a fixture; no provider calls.
import {createDB as broadcastDB} from '../broadcast/local-db.mjs';
import {readFile} from 'node:fs/promises';
export const OWNER='00000000-0000-0000-0000-000000000001';
export async function createDB(){
 const db=await broadcastDB();
 await db.exec(`
 alter table public.tv_universe_nodes add column slug text unique,add column name text,add column body text,add column tags text[] default '{}',add column classification text default 'fiction',add column source text,add column updated_at timestamptz default now();
 alter table public.tv_universe_nodes alter column status set default 'active';
 alter table public.tv_ai_generation_jobs add column experiment_id uuid,add column max_cost numeric default 0;
 alter table public.tv_editorial_plans add column data jsonb not null default '{}',add column category text,add column title text,add column experiment_id uuid;
 create table public.tv_universe_content_weights(category text primary key,label text,weight int);
 insert into public.tv_universe_content_weights values('absurd','Абсурд',50),('mysql','MySQL',50);
 create table public.tv_ai_experiments(id uuid primary key default gen_random_uuid(),quote jsonb,request jsonb);
 create table public.tv_editorial_audit(actor_id uuid,action text,details jsonb);
 create function private.tv_editorial_plan(actor uuid,p jsonb) returns jsonb language plpgsql as $$declare r public.tv_editorial_plans;begin
 perform private.tv_editorial_lock();
 if p ? 'existing_id' then select * into r from public.tv_editorial_plans where id=(p->>'existing_id')::uuid;return jsonb_build_object('plan',to_jsonb(r),'replayed',true);end if;
 insert into public.tv_editorial_plans(source,category,topic_id,format_id,audience,dry_run,status,data) values(coalesce(p->>'test_source','topic'),coalesce(p->>'category','absurd'),nullif(p->>'topic_id','')::uuid,nullif(p->>'format_id','')::uuid,coalesce(p->>'audience','public'),coalesce((p->>'force_mock')::boolean,false),'proposed','{}') returning * into r;
 return jsonb_build_object('plan',to_jsonb(r));end $$;
 create function private.tv_editorial_prepare(plan_id uuid,actor uuid,p jsonb) returns jsonb language plpgsql as $$declare eid uuid;gid uuid;r public.tv_editorial_plans;begin
 select * into r from public.tv_editorial_plans where id=plan_id;
 if r.experiment_id is not null then return jsonb_build_object('id',r.experiment_id,'replayed',true);end if;
 insert into public.tv_ai_experiments(quote,request) values('[]','{}') returning id into eid;
 insert into public.tv_ai_generation_jobs(experiment_id,status,snapshot) values(eid,'queued',jsonb_build_object('context','{}'::jsonb,'model',jsonb_build_object('input_limit',32000),'prompt',jsonb_build_object('body','Rules','data','{}'::jsonb))) returning id into gid;
 update public.tv_editorial_plans set experiment_id=eid,generation_id=gid,status='planned' where id=plan_id;
 return jsonb_build_object('id',eid,'max_cost',0);end $$;
 create function private.tv_editorial_retry(plan_id uuid,actor uuid,p jsonb,is_auto boolean default false) returns jsonb language plpgsql as $$begin
 update public.tv_editorial_plans set experiment_id=null where id=plan_id;return private.tv_editorial_prepare_v1(plan_id,actor,p);end $$;
 create function private.tv_editorial_ingest(plan_id uuid) returns jsonb language plpgsql as $$begin
 update public.tv_editorial_plans set status='ready' where id=plan_id and status='validating';return '{"ok":true}'::jsonb;end $$;
 create function public.rpc_tv_editorial_dispatch_guard(p jsonb) returns boolean language sql as $$select true$$;
 create function public.tv_editorial_schedule_tick() returns jsonb language sql as $$select '{"skipped":"automation_off"}'::jsonb$$;
 create function public.rpc_tv_editorial(p_action text,p jsonb) returns jsonb language plpgsql as $$begin
 return private.tv_editorial_plan('${OWNER}',p||jsonb_build_object('force_mock',p_action='dry_run'));end $$;
 create function public.rpc_tv_universe(p_action text,p jsonb) returns jsonb language plpgsql as $$begin
 update public.tv_universe_nodes set name=p->>'name',body=p->>'body',data=p->'data',status=p->>'status',version=version+1 where id=(p->>'id')::uuid;return '{"ok":true}'::jsonb;end $$;
 insert into public.tv_universe_nodes(kind,slug,name,body,status,approval,visibility,data) values('lore','test-topic','Test','Synthetic fixture','active','approved','public_fiction','{"editorial_kind":"topic","category":"absurd"}');
 `);
 for(const file of ['20261129220835_internet_humor_engine.sql','20261129220836_humor_quality_pack.sql'])await db.exec(await readFile(new URL('../../supabase/migrations/'+file,import.meta.url),'utf8'));
 return db;
}
export async function rpc(db,action,p={}){return (await db.query('select public.rpc_tv_humor($1,$2::jsonb) result',[action,JSON.stringify(p)])).rows[0].result}
export async function worker(db,action,p={}){return (await db.query('select public.rpc_tv_humor_worker($1,$2::jsonb) result',[action,JSON.stringify(p)])).rows[0].result}
export async function plan(db,p={}){return (await db.query('select private.tv_editorial_plan($1,$2::jsonb) result',[OWNER,JSON.stringify(p)])).rows[0].result}
