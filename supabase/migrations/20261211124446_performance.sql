set local lock_timeout='3s';
-- Completed rounds are immutable. Queue IDs in the settlement transaction.
-- Consume under the same wallet lock as rpc_achievements_check. No chronological watermark.
create table private.perf_pending(uid uuid not null, rid uuid not null, primary key(uid,rid));
create table private.perf_progress(uid uuid primary key, facts jsonb not null, series jsonb);
revoke all on private.perf_pending,private.perf_progress from public,anon,authenticated,service_role;

create function private.perf_enqueue() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into private.perf_pending values(new.user_id,new.id) on conflict do nothing;
 return new;
end $$;
create trigger perf_finished after insert or update of status on public.casino_rounds
 for each row when(new.status='finished') execute function private.perf_enqueue();

-- Reducible flags from 20261201010000. A NULL list is the cold rebuild.
create function private.perf_delta(p_user uuid,ids uuid[]) returns jsonb language sql stable set search_path='' as $$
  with r as (
    select game_slug, bet_total, payout, state, finished_at, (finished_at at time zone 'Asia/Nicosia') lt
    from public.casino_rounds where user_id = p_user and status = 'finished' and (ids is null or id=any(ids))
  ), agg as (
    select count(*) n, jsonb_object_agg(game_slug,true) games, coalesce(sum(bet_total), 0) wagered,
      bool_or(payout - bet_total >= 2000) big_win,
      bool_or(bet_total - payout >= 2000) big_loss,
      bool_or(game_slug = 'roulette' and (state->>'number')::int = 0 and exists (
        select 1 from jsonb_array_elements(state->'lines') l where (l->>'win')::numeric > 0 and l->'n' @> '[0]'::jsonb)) roulette_zero,
      bool_or(game_slug = 'roulette' and exists (
        select 1 from jsonb_array_elements(state->'lines') l where l->>'t' = 'straight' and (l->>'win')::numeric > 0)) roulette_straight,
      bool_or(game_slug = 'blackjack' and exists (
        select 1 from jsonb_array_elements(state->'hands') x where x->>'result' = 'blackjack')) bj_natural,
      bool_or(game_slug = 'blackjack' and exists (
        select 1 from jsonb_array_elements(state->'hands') x where (x->>'doubled')::boolean and x->>'result' = 'win')) bj_double,
      bool_or(game_slug = 'crash' and state->>'phase' = 'CASHED' and (state->>'cashout')::numeric >= 10) crash_x10,
      bool_or(game_slug = 'crash' and state->>'phase' = 'CRASHED' and (state->>'crash')::numeric <= 1) crash_instant,
      bool_or(game_slug = 'mines' and state->>'phase' = 'CASHED' and jsonb_array_length(coalesce(state->'revealed', '[]')) >= 5) mines_5,
      bool_or(game_slug = 'mines' and state->>'phase' = 'BOOM' and jsonb_array_length(coalesce(state->'revealed', '[]')) >= 5) mines_boom,
      bool_or(game_slug = 'dice' and (state->>'won')::boolean and (state->>'chance')::numeric <= 10) dice_sniper,
      bool_or(game_slug = 'higher_lower' and state->>'phase' = 'CASHED' and (state->>'wins')::int >= 5) hl_5,
      bool_or(game_slug = 'businka_slots' and coalesce((state->>'freeSpins')::int, 0) > 0) slots_free,
      bool_or(game_slug = 'plinko' and ((state->>'bucket')::int <= 2 or (state->>'bucket')::int >= 10)) plinko_edge,
      bool_or(game_slug = 'horse' and (state->>'winner')::int = 7 and exists (
        select 1 from jsonb_array_elements(state->'lines') l where (l->>'h')::int = 7 and (l->>'win')::numeric > 0)) horse_zhdun,
      bool_or(extract(hour from lt) < 6) night,
      bool_or(extract(isodow from lt) = 5 and extract(hour from lt) >= 17) friday
    from r
  ) select to_jsonb(agg) from agg
$$;
create function private.perf_merge(a jsonb,b jsonb) returns jsonb language sql immutable set search_path='' as $$
 select jsonb_object_agg(k,case
   when k in ('n','wagered') then to_jsonb(coalesce((a->>k)::numeric,0)+(b->>k)::numeric)
   when k='games' then coalesce(nullif(a->k,'null'),'{}')||coalesce(nullif(b->k,'null'),'{}')
   else to_jsonb(coalesce((a->>k)::boolean,false) or coalesce((b->>k)::boolean,false)) end)
 from jsonb_object_keys(b) k
$$;
-- Only the expanded catalog needs ordered runs. Re-evaluate those once per
-- changed history, including late/backdated results, never per reward pass.
create function private.perf_series(p_user uuid) returns jsonb language sql stable set search_path='' as $$
 with r as materialized (
  select id,game_slug,bet_total,payout,state,finished_at,
   finished_at at time zone 'Europe/Nicosia' lt,
   row_number() over(order by finished_at,id) rn
  from public.casino_rounds where user_id=p_user and status::text='finished'
 ), a as (
  select coalesce(max((game_slug='mines' and state->>'phase'='CASHED' and jsonb_array_length(coalesce(state->'revealed','[]'))>=10)::int),0) mines_10,
   coalesce(max((game_slug='higher_lower' and state->>'phase'='CASHED' and (state->>'wins')::int>=10)::int),0) hl_10,
   coalesce(max((game_slug='crash' and state->>'phase'='CASHED' and (state->>'cashout')::numeric>=50)::int),0) crash_x50,
   count(*) filter(where game_slug='crash' and state->>'phase'='CASHED' and (state->>'cashout')::numeric between 1.01 and 1.10) crash_paper,
   coalesce(max((game_slug='dice' and not (state->>'won')::boolean and (state->>'chance')::numeric=95)::int),0) dice_safe_fail,
   coalesce(max((game_slug='dice' and (state->>'won')::boolean and (state->>'chance')::numeric=2)::int),0) dice_2,
   count(distinct state->>'bucket') filter(where game_slug='plinko' and (state->>'bucket')::int in (0,12)) plinko_both,
   count(distinct case when (state->>'number')::int=0 then 'zero'
     when (state->>'number')::int=any(array[1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]) then 'red' else 'black' end)
     filter(where game_slug='roulette' and payout>bet_total) roulette_three,
   count(*) filter(where game_slug='roulette' and exists(select from jsonb_array_elements(state->'lines') l where l->>'t'='straight' and l->'n'='[17]'::jsonb and (l->>'win')::numeric>0)) roulette_17,
   coalesce(max((game_slug='blackjack' and exists(select from jsonb_array_elements(state->'hands') h where h->>'result'='win' and jsonb_array_length(h->'cards')>=5))::int),0) bj_five,
   coalesce(max((game_slug='businka_slots' and payout>=100*bet_total)::int),0) slots_x100,
   coalesce(max((game_slug='horse' and payout>bet_total and jsonb_array_length(state->'lines')>=4)::int),0) horse_double,
   coalesce(max((lt::time>=time '06:00' and lt::time<time '08:00')::int),0) early_bird,
   count(distinct lt::date) days_30, coalesce(sum(bet_total),0) wagered_100k,
   coalesce(max((bet_total=666 and payout>bet_total)::int),0) bet_666,
   coalesce(max((bet_total=1337 and payout=0)::int),0) loss_1337,
   coalesce(max((extract(month from lt)=12 and extract(day from lt)=31 and extract(hour from lt)=23)::int),0) ny_last
  from r
 ), daily as (
  select count(*) n,count(*) filter(where lt::time>=time '13:00' and lt::time<time '14:00') lunch,
   count(*) filter(where game_slug='blackjack' and exists(select from jsonb_array_elements(state->'hands') h where h->>'result'='blackjack')) bj
  from r group by lt::date
 ), sequences as (
  select *,sum((payout<=bet_total)::int) over(order by rn) wg,
   sum((payout<>0)::int) over(order by rn) lg,
   sum((bet_total<>1)::int) over(order by rn) og,
   rn-row_number() over(partition by game_slug,bet_total order by rn) cg
  from r
 ), runs as (
  select coalesce(max(n),0) win from (select count(*) n from sequences where payout>bet_total group by wg) x
 ), losses as (
  select coalesce(max(n),0) loss from (select count(*) n from sequences where payout=0 group by lg) x
 ), ones as (
  select coalesce(max(n),0) n from (select count(*) n from sequences where bet_total=1 group by og) x
 ), conveyor as (
  select coalesce(max(n),0) n from (
   select count(*) over(partition by game_slug,bet_total,cg order by finished_at range between interval '5 minutes' preceding and current row) n from sequences
  ) x
 ), rb as materialized (
  -- Only the final stake/payout entry of a round is its post-round balance.
  -- Bonus/egg/challenge entries on the same round must not masquerade as settlement.
  select r.id,r.finished_at,r.lt,t.id tx_id,t.balance_after
  from r join lateral(select id,balance_after from public.wallet_transactions t
    where t.user_id=p_user and t.round_id=r.id and t.type::text in ('bet','payout') order by id desc limit 1) t on true
 ), extra as (
  select jsonb_build_object(
   'bj_three',case when coalesce((select max(bj) from daily),0)>=3 then 1 else 0 end,
   'horse_all',(select count(distinct l->>'h') from r cross join lateral jsonb_array_elements(state->'lines') l where game_slug='horse' and (l->>'win')::numeric>0),
   'marathon',coalesce((select max(n) from daily),0),'lunch',coalesce((select max(lunch) from daily),0),
   'streak_win_5',runs.win,'streak_loss_10',losses.loss,'bet_1_x10',ones.n,'conveyor',conveyor.n,
   'weekend',coalesce((select max(n) from(select count(distinct extract(isodow from lt)) n from r where extract(isodow from lt) in (6,7) group by date_trunc('week',lt)) x),0),
   'comeback',case when exists(select from rb x join rb y on y.tx_id>x.tx_id and y.lt::date=x.lt::date where x.balance_after<100 and y.balance_after>=5000) then 1 else 0 end,
   'zero_balance',case when exists(select from rb where balance_after=0) then 1 else 0 end
  )||to_jsonb(a) p from a,runs,losses,ones,conveyor
 ) select p from extra
$$;
create function private.perf_read(p_user uuid) returns private.perf_progress
 language plpgsql security definer set search_path='' as $$
declare s private.perf_progress; ids uuid[];
begin
 perform 1 from public.wallets where user_id=p_user for update;
 if not found then raise exception 'wallet missing'; end if;
 select * into s from private.perf_progress where uid=p_user;
 with delta as (delete from private.perf_pending where uid=p_user returning rid)
 select array_agg(rid) into ids from delta;
 if s.uid is null or ids is not null then
   s.facts:=private.perf_merge(s.facts,private.perf_delta(p_user,case when s.uid is not null then ids end));
   s.series:=case when exists(select from pg_proc where oid='private.ach_state_pre_perf(uuid)'::regprocedure and md5(trim(prosrc))='008be091f4af1f6ec0ef5ccd389d1f2f') then private.perf_series(p_user) end;
   insert into private.perf_progress values(p_user,s.facts,s.series)
   on conflict(uid) do update set facts=excluded.facts,series=excluded.series returning * into s;
 end if;
 return s;
end $$;
-- Eligibility outside rounds stays live. Drop a user's private.perf_progress
-- row under the wallet lock to force a rebuild on the next check.
create function private.perf_base(p_user uuid, f jsonb) returns jsonb language sql stable set search_path='' as $$
 with agg as (select (f->>'n')::bigint n,(f->>'wagered')::numeric wagered,
   (select count(*) from jsonb_object_keys(f->'games')) games,
   (f->>'big_win')::boolean big_win,
   (f->>'big_loss')::boolean big_loss,
   (f->>'roulette_zero')::boolean roulette_zero,
   (f->>'roulette_straight')::boolean roulette_straight,
   (f->>'bj_natural')::boolean bj_natural,
   (f->>'bj_double')::boolean bj_double,
   (f->>'crash_x10')::boolean crash_x10,
   (f->>'crash_instant')::boolean crash_instant,
   (f->>'mines_5')::boolean mines_5,
   (f->>'mines_boom')::boolean mines_boom,
   (f->>'dice_sniper')::boolean dice_sniper,
   (f->>'hl_5')::boolean hl_5,
   (f->>'slots_free')::boolean slots_free,
   (f->>'plinko_edge')::boolean plinko_edge,
   (f->>'horse_zhdun')::boolean horse_zhdun,
   (f->>'night')::boolean night,
   (f->>'friday')::boolean friday
 ), daily as (select count(*) d from public.daily_claims where user_id = p_user),
  phoenix as (
    select exists (
      select 1 from public.wallet_transactions a
      where a.user_id = p_user and a.type = 'bonus' and a.metadata->>'kind' = 'rescue'
        and exists (select 1 from public.wallet_transactions b where b.user_id = p_user and b.id > a.id and b.balance_after >= 3000)) ok
  )
  select jsonb_build_object(
    'progress', jsonb_build_object('first_round', least(agg.n, 1), 'rounds_50', agg.n, 'rounds_300', agg.n, 'all_games', agg.games,
                                   'wagered_20k', agg.wagered, 'daily_7', daily.d),
    'done', jsonb_build_object(
      'first_round', agg.n >= 1, 'rounds_50', agg.n >= 50, 'rounds_300', agg.n >= 300, 'all_games', agg.games >= 9,
      'wagered_20k', agg.wagered >= 20000, 'daily_7', daily.d >= 7,
      'big_win', coalesce(agg.big_win, false), 'big_loss', coalesce(agg.big_loss, false), 'phoenix', phoenix.ok,
      'roulette_zero', coalesce(agg.roulette_zero, false), 'roulette_straight', coalesce(agg.roulette_straight, false),
      'bj_natural', coalesce(agg.bj_natural, false), 'bj_double', coalesce(agg.bj_double, false),
      'crash_x10', coalesce(agg.crash_x10, false), 'crash_instant', coalesce(agg.crash_instant, false),
      'mines_5', coalesce(agg.mines_5, false), 'mines_boom', coalesce(agg.mines_boom, false),
      'dice_sniper', coalesce(agg.dice_sniper, false), 'hl_5', coalesce(agg.hl_5, false),
      'slots_free', coalesce(agg.slots_free, false), 'plinko_edge', coalesce(agg.plinko_edge, false),
      'horse_zhdun', coalesce(agg.horse_zhdun, false), 'night', coalesce(agg.night, false), 'friday', coalesce(agg.friday, false),
      'mandarins', exists (select 1 from public.ny_mandarin_winners where user_id = p_user)))
  from agg, daily, phoenix
$$;
create function private.perf_expanded(p_user uuid,f jsonb, series jsonb) returns jsonb language sql stable set search_path='' as $$
 with extra as (select series||jsonb_build_object(
   'balance_50k',case when greatest(coalesce((select max(balance_after) from public.wallet_transactions where user_id=p_user),0),coalesce((select balance from public.wallets where user_id=p_user),0))>=50000 then 1 else 0 end,
   'shop_first',case when exists(select from public.shop_owned where coalesce(gift_from,user_id)=p_user)
     or exists(select from public.shop_orders where user_id=p_user and status<>'refunded') then 1 else 0 end,
   'shop_set',(select count(distinct i.kind) from public.shop_owned o join public.shop_items i on i.id=o.item_id where o.user_id=p_user and i.kind in ('frame','badge','title','background')),
   'shop_mythic',case when exists(select from public.shop_owned o join public.shop_items i on i.id=o.item_id where coalesce(o.gift_from,o.user_id)=p_user and i.meta ? 'anim') then 1 else 0 end,
   'gift_3',(select count(*) from public.shop_owned where gift_from=p_user and user_id<>p_user),
   'ai_joke',least(1,(select count(*) from public.shop_orders where user_id=p_user and item_id='svc-ai-joke' and status='aired')),
   'ai_joke_5',(select count(*) from public.shop_orders where user_id=p_user and item_id='svc-ai-joke' and status='aired'),
   'quiz_3',(select count(distinct a.quiz_id) from public.tv_quiz_answers a join public.tv_quizzes q on q.id=a.quiz_id where a.user_id=p_user and a.place is not null and a.reward>0 and q.settled_at is not null),
   'challenge_3',(select count(*) from public.tv_challenges where winner_id=p_user and won_at is not null),
   'eggs_10',(select count(*) from public.egg_finds where user_id=p_user),
   'ach_40',(select count(*) from public.user_achievements where user_id=p_user and achievement_id<>'ach_40')
  ) p
 ), old as(select private.perf_base(p_user,f) st)
 select jsonb_build_object('progress',(old.st->'progress')||extra.p,
  'done',(old.st->'done')||coalesce((select jsonb_object_agg(c.id,coalesce((extra.p->>c.id)::numeric,0)>=coalesce(c.goal,1))
    from public.achievements c where extra.p ? c.id),'{}'::jsonb)) from old,extra
$$;

-- Support main and the expanded catalog from PR 74. Refuse unknown logic.
do $$ declare src text:= (select prosrc from pg_proc where oid='private.ach_state(uuid)'::regprocedure);
begin
 if (select md5(trim(prosrc)) from pg_proc where oid='public.tv_office_replays(uuid)'::regprocedure) <> '00f00e9856598aa13bd9faddee49dd5b' then
   raise exception 'Unknown replay rules, review migration before applying';
 end if;
 if md5(trim(src))='008be091f4af1f6ec0ef5ccd389d1f2f' and
   (select md5(trim(prosrc)) from pg_proc where oid=to_regprocedure('private.ach_state_before_3(uuid)')) is distinct from '24ec1f3aed25673ff48ee79e49565c6f' then
   raise exception 'Unknown base rules';
 end if;
 if md5(trim(src)) not in ('24ec1f3aed25673ff48ee79e49565c6f','008be091f4af1f6ec0ef5ccd389d1f2f') then
   raise exception 'Unknown achievement rules, review migration before applying';
 end if;
end $$;
alter function private.ach_state(uuid) rename to ach_state_pre_perf;
create function private.ach_state(p_user uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare s private.perf_progress;
begin
 s:=private.perf_read(p_user);
 if s.series is null then return private.perf_base(p_user,s.facts); end if;
 return private.perf_expanded(p_user,s.facts,s.series);
end $$;
revoke all on function private.ach_state(uuid),private.perf_read(uuid),private.perf_enqueue(),private.perf_merge(jsonb,jsonb),
 private.perf_delta(uuid,uuid[]),private.perf_series(uuid),private.perf_expanded(uuid,jsonb,jsonb),private.perf_base(uuid,jsonb)
 from public,anon,authenticated,service_role;


-- Keep the certificate's original UTC boundaries and deterministic tie order.
create function public.rpc_year_certificate() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me public.profiles; result jsonb;
begin
 me:=private.caller();
 with r as materialized (
  select id,created_at,game_slug,bet_total,payout,payout-bet_total n,(created_at at time zone 'UTC')::date d
  from public.casino_rounds where user_id=me.id and status='finished'
  and created_at >= timestamptz '2026-01-01 00:00+00' and created_at < timestamptz '2027-01-01 00:00+00'
 )
 select jsonb_build_object('rounds',count(*),'bet',coalesce(sum(bet_total),0),'pay',coalesce(sum(payout),0),
 'best',(select jsonb_build_object('n',n,'g',game_slug) from r order by n desc,created_at,id limit 1),
 'worst',(select jsonb_build_object('n',n,'g',game_slug) from r order by n,created_at,id limit 1),
 'fav',(select jsonb_build_array(game_slug,count(*)) from r group by game_slug order by count(*) desc,min(created_at),game_slug limit 1),
 'day',(select jsonb_build_array(d,count(*)) from r group by d order by count(*) desc,d limit 1))
 into result from r;
 return result;
end $$;

-- Latest eligible replay per game, without sorting the entire archive.
create index perf_tv_finished on public.casino_rounds(game_slug,finished_at desc,id desc) where status='finished';
create or replace function public.tv_office_replays(p_viewer uuid) returns jsonb language sql stable security invoker set search_path='' as $$
with permitted as (select 1 from public.tv_office_viewers v join public.profiles p on p.id=v.user_id where v.user_id=p_viewer and v.enabled and p.status='active'),
rounds as (select latest.* from public.game_definitions g cross join lateral (
 select r.id,r.game_slug,r.finished_at,r.state,p.display_name,p.avatar from public.casino_rounds r
 join public.profiles p on p.id=r.user_id join public.tv_participant_consent c on c.user_id=p.id and c.enabled
 where r.game_slug=g.slug and r.status='finished' and p.status='active' order by r.finished_at desc,r.id desc limit 1) latest),
items as (select finished_at,jsonb_build_object('id',id,'game',game_slug,'finished_at',finished_at,'participant',jsonb_build_object('name',display_name,'avatar',avatar),'result',case game_slug
when 'roulette' then jsonb_build_object('number',state->'number','color',state->'color')
when 'dice' then jsonb_build_object('roll',state->'roll')
when 'blackjack' then jsonb_build_object('dealerTotal',state->'dealerTotal')
when 'mines' then jsonb_build_object('revealed_count',case when jsonb_typeof(state->'revealed')='array' then jsonb_array_length(state->'revealed') end)
when 'plinko' then jsonb_build_object('bucket',state->'bucket')
when 'horse' then jsonb_build_object('winner',state->'winner')
when 'higher_lower' then jsonb_build_object('steps',case when jsonb_typeof(state->'history')='array' then jsonb_array_length(state->'history') end)
when 'businka_slots' then jsonb_build_object('spins',case when jsonb_typeof(state->'spins')='array' then jsonb_array_length(state->'spins') end)
when 'crash' then jsonb_build_object('crash',state->'crash')
else '{}'::jsonb end) item from rounds)
select case when exists(select 1 from permitted) then coalesce((select jsonb_agg(item order by finished_at desc) from items),'[]'::jsonb) else null end;
$$;
revoke all on function public.tv_office_replays(uuid) from public,anon,authenticated;
grant execute on function public.tv_office_replays(uuid) to service_role;
-- Bounded, untrusted RUM samples. Never store URLs, messages, names or account IDs in samples.
create table private.perf_samples (
 at_time timestamptz not null default now(), version text not null, device text not null,
 metric text not null, label text not null, value integer not null
);
create index perf_time on private.perf_samples(at_time);
create table private.perf_limit(uid uuid primary key, sent timestamptz not null);
revoke all on private.perf_samples, private.perf_limit from public,anon,authenticated,service_role;
create function public.rpc_perf_batch(p_version text,p_device text,p_samples jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me public.profiles;
begin
 me:=private.caller();
 if p_version is null or p_version !~ '^[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}$'
 or p_device is null or p_device not in ('mobile','desktop')
 or jsonb_typeof(p_samples) is distinct from 'array' or jsonb_array_length(p_samples) not between 1 and 32
 or octet_length(p_samples::text)>8192 then raise exception 'invalid_samples'; end if;
 insert into private.perf_limit values(me.id,now()) on conflict(uid) do update set sent=excluded.sent
 where private.perf_limit.sent<=now()-interval '25 seconds';
 if not found then return '{"ok":true,"accepted":false}'; end if;
 insert into private.perf_samples(version,device,metric,label,value)
 select p_version,p_device,m,l,least(v,100000000) from jsonb_to_recordset(p_samples) as x(m text,l text,v integer)
 where v>=0 and ((m in ('rpc','rpc_error') and l ~ '^rpc_[a-z0-9_]{1,48}$' and exists(
 select from pg_proc f where f.pronamespace='public'::regnamespace and f.proname=l))
 or (m in ('load','route','fps','kb','js_error','tv_delay','tv_error') and
 l in ('lobby','profile','roulette','plinko','dice','mines','higher_lower','horse','slots','blackjack','crash','history','shop','admin','office','rating','fairness','line','eggs','tv','other')));
 delete from private.perf_samples where ctid in (select ctid from private.perf_samples where at_time<now()-interval '15 days' limit 256);
 return '{"ok":true,"accepted":true}';
end $$;

create function public.rpc_perf_report(p_hours int default 24) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform private.require_staff('admin');
 if p_hours is null or p_hours not in (1,24,168) then raise exception 'bad_window'; end if;
 return (with s as materialized (
 select *,floor(extract(epoch from (now()-at_time))/(p_hours*300))::int bucket
 from private.perf_samples where at_time>now()-make_interval(hours=>p_hours)
 ), totals as (
 select metric,label,device,version,count(*) n,round(avg(value),1) mean,
 percentile_disc(array[0.5,0.95,0.99]) within group(order by value) pct
 from s group by 1,2,3,4
 ), trend as (select metric,bucket,count(*) n,round(avg(value),1) mean from s group by 1,2)
 select jsonb_build_object('tv',coalesce((select jsonb_agg(jsonb_build_object(
 'name',name,'age',floor(extract(epoch from now()-last_seen)),'version',client_version))
 from public.tv_broadcast_devices where revoked_at is null and expires_at>now()),'[]'),'rows',coalesce((select jsonb_agg(t order by n desc) from totals t),'[]'),
 'trend',coalesce((select jsonb_agg(t) from trend t),'[]')));
end $$;
revoke all on function public.rpc_year_certificate(),public.rpc_perf_report(int),public.rpc_perf_batch(text,text,jsonb) from public,anon,service_role;
grant execute on function public.rpc_year_certificate(),public.rpc_perf_report(int),public.rpc_perf_batch(text,text,jsonb) to authenticated;
