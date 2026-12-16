create table private.exchange_members (
 slot integer primary key check(slot between 0 and 5),
 player uuid unique not null references public.profiles(id),
 dealer uuid unique not null references public.profiles(id),
 check(player<>dealer)
);
create table private.exchange_live(k integer primary key check(k=1),version integer not null,body jsonb not null);
create table private.exchange_requests(k text primary key,reply jsonb);
create table private.exchange_rounds(id uuid primary key,slot integer not null,finished timestamptz not null);
revoke all on private.exchange_members,private.exchange_live,private.exchange_requests,private.exchange_rounds from public,anon,authenticated;
create function private.exchange_enqueue() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into private.exchange_rounds select new.id,slot,clock_timestamp() from private.exchange_members where player=new.user_id on conflict do nothing;
 return new;
end $$;
revoke all on function private.exchange_enqueue() from public,anon,authenticated;
-- Run once, before starting the service. Supply ordered player UUIDs as a json array.
create function private.exchange_enroll(players jsonb) returns void language plpgsql set search_path='' as $$
declare p uuid; d uuid; i integer:=0;
begin
 lock table private.exchange_members in exclusive mode;
 if exists(select from private.exchange_members) or jsonb_array_length(players) not in (5,6) then raise exception 'invalid_roster'; end if;
 for p in select value::uuid from jsonb_array_elements_text(players) loop
   if not exists(select from public.profiles where id=p and status='active' and not must_change_password) then raise exception 'ineligible_member'; end if;
   d:=gen_random_uuid();
   insert into auth.users(id,banned_until,raw_app_meta_data) values(d,'infinity','{"exchange_dealer":true}');
   perform public.svc_create_profile(null,d,'ex_'||left(replace(d::text,'-',''),16),'Биржа · стол '||(i+1),'player',0,null,false);
   insert into private.exchange_members values(i,p,d);
   i:=i+1;
 end loop;
end $$;
revoke all on function private.exchange_enroll(jsonb) from public,anon,authenticated;
create table private.exchange_clock(
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 secret text not null default encode(extensions.gen_random_bytes(32),'hex'),
 anon_jwt text not null
);
revoke all on private.exchange_clock from public,anon,authenticated;
create function private.exchange_pulse() returns void language plpgsql security definer set search_path='' as $$
begin
 perform net.http_post(
   url:='https://kdsowktuirtkxnmtyoaz.supabase.co/functions/v1/exchange/tick',
   headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||anon_jwt,'x-exchange-tick',secret),
   body:='{}'::jsonb,timeout_milliseconds:=20000)
 from private.exchange_clock where enabled;
end $$;
revoke all on function private.exchange_pulse() from public,anon,authenticated;
