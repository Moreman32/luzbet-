// Compatibility integration: real Universe, AI Lab, Editorial and stage-15 migrations.
// Identity/game event input and platform extensions are local fixtures. No hosted mutations.
import {readFile,readdir} from 'node:fs/promises';
import {OWNER} from './local-db.mjs';
export async function editorialDB(){
 const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');const db=new PGlite();
 await db.exec(`create schema private;create schema auth;create schema extensions;create schema cron;create schema vault;create schema net;
 create role anon;create role authenticated;create role service_role;
 create table profiles(id uuid primary key,role text,status text,display_name text);insert into profiles values('${OWNER}','owner','active','Synthetic Owner');
 select set_config('test.actor','${OWNER}',false);
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.actor',true),'')::uuid$$;
 create function private.require_staff(text) returns public.profiles language plpgsql as $$declare a public.profiles;begin select * into a from public.profiles where id=auth.uid() and status='active' and role in ('owner','admin');if a.id is null then raise exception 'forbidden';end if;return a;end$$;
 create function extensions.digest(text,text) returns bytea language sql as $$select decode(md5($1),'hex')$$;
 create function extensions.gen_random_bytes(int) returns bytea language sql as $$select decode(md5(random()::text)||md5(random()::text),'hex')$$;
 create function cron.schedule(text,text,text) returns bigint language sql as $$select 1::bigint$$;
 create table vault.decrypted_secrets(name text,decrypted_secret text);
 create function vault.create_secret(text,text,text) returns uuid language plpgsql as $$begin insert into vault.decrypted_secrets values($2,$1);return gen_random_uuid();end$$;
 create table net.qa_requests(body jsonb);
 create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds int) returns bigint language plpgsql as $$begin insert into net.qa_requests values(body);return 1;end$$;
 create table public.casino_rounds(id uuid primary key,game_slug text);
 create table public.tv_events(id bigint primary key,event_key text,kind text,source_type text,source_id text,priority int,occurred_at timestamptz,status text,available_at timestamptz,lease_token uuid,lease_until timestamptz,completed_at timestamptz,payload jsonb);
 create table public.tv_editorial_items(id bigint primary key,priority int,occurred_at timestamptz,status text,event_ids bigint[]);
 create function public.tv_claim_events(integer) returns setof public.tv_events language sql as $$select * from public.tv_events limit $1$$;
 `);
 const dir=new URL('../../supabase/migrations/',import.meta.url);const files=(await readdir(dir)).sort();
 const selected=files.filter(f=>(f>='20261128222414'&&f<'20261129000000'&&f.includes('tv_universe'))||(f>='20261129111724'&&f<'20261129180000'&&(/tv_ai_|editorial_/.test(f)))||f.startsWith('2026112922083'));
 try{for(const f of selected){try{await db.exec(await readFile(new URL(f,dir),'utf8'))}catch(e){throw Error(f+': '+e.message,{cause:e})}}return db}catch(e){await db.close();throw e}
}
