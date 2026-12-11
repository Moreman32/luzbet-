insert into auth.users(id) values ('00000000-0000-0000-0000-000000000001'),('00000000-0000-0000-0000-000000000002');
select public.svc_create_profile(null,'00000000-0000-0000-0000-000000000001','perf_player','Тестер','player',10000,null,false);
select public.svc_create_profile(null,'00000000-0000-0000-0000-000000000002','perf_admin','Админ','owner',10000,null,false);
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000001","aal":"aal2"}',true);
select public.rpc_me();
create function pg_temp.rounds(n int) returns void language sql as $$
 insert into public.casino_rounds(user_id,game_slug,rule_version_id,status,bet_total,payout,seed_id,nonce,client_seed,server_seed_hash,idempotency_key,request_hash,request,state,created_at,finished_at)
 select s.user_id,'dice',v.id,'finished',10,20,s.id,g+(select count(*) from public.casino_rounds),'test',s.server_seed_hash,gen_random_uuid()::text,'test','{}','{"won":true,"chance":2}',
 '2026-02-01'::timestamptz+g*interval '1 minute','2026-02-01'::timestamptz+g*interval '1 minute'
 from public.fair_seeds s cross join generate_series(1,n) g join public.game_rule_versions v on v.game_slug='dice' and v.is_current
 where s.user_id=auth.uid() and s.status='active';
$$;
select pg_temp.rounds(4100);
