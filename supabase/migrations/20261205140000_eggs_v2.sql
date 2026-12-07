-- Eggs v2: additive migration. Existing games, rare awards and financial ledger remain unchanged.
alter table public.egg_catalog add column if not exists level text not null default 'easy';
alter table public.egg_catalog drop constraint if exists egg_catalog_level_check;
alter table public.egg_catalog add constraint egg_catalog_level_check check (level in ('easy','medium','hard','final'));
alter table public.egg_finds add column if not exists tv_at timestamptz;
insert into public.egg_catalog(id,title,kind,reward,sort,level) values
 ('not_found','Строка не найдена','egg',500,21,'easy'),
 ('sudo','Не в sudoers','egg',500,22,'easy'),
 ('footer_dot','Внимательный','egg',500,23,'easy'),
 ('leet','Элита','egg',1000,24,'medium'),
 ('error404','Ставка не найдена','egg',1000,25,'medium'),
 ('devil_dozen','Чёртова дюжина','egg',1000,26,'medium'),
 ('seed_luzbet','Свой человек','egg',1000,27,'medium'),
 ('shake','Трясун','egg',1000,28,'medium'),
 ('night_backup','Ночной бэкап','egg',1500,29,'hard'),
 ('devtools','Хакер из DevTools','egg',1500,30,'hard'),
 ('tv_word','Шифровальщик','egg',1500,31,'hard'),
 ('archeologist','Главный археолог','egg',5000,32,'final')
on conflict (id) do update set title=excluded.title, reward=excluded.reward, sort=excluded.sort, level=excluded.level;
update public.egg_catalog set level='medium' where kind='rare';

-- Central posting point, preserving post_tx, idempotency and profile restrictions.
create or replace function private.egg_award(p_user uuid, p_egg text, p_round uuid default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare c public.egg_catalog; n int; final_result jsonb;
begin
  select * into c from public.egg_catalog where id=p_egg;
  if c.id is null then return jsonb_build_object('ok',false,'error','unknown_egg'); end if;
  if not exists(select 1 from public.profiles where id=p_user and status <> 'disabled')
     or exists(select 1 from public.tv_host_state where user_id=p_user) then
    return jsonb_build_object('ok',false,'error','not_eligible');
  end if;
  if p_egg='archeologist' and (select count(*) from public.egg_finds where user_id=p_user and egg_id<>'archeologist')<>25 then
    return jsonb_build_object('ok',false,'error','incomplete_collection');
  end if;
  -- Serializes concurrently presented discoveries for the same wallet.
  perform 1 from public.wallets where user_id=p_user for update;
  insert into public.egg_finds(user_id,egg_id,reward,round_id)
    values(p_user,p_egg,c.reward,p_round) on conflict do nothing;
  if not found then
    return jsonb_build_object('ok',true,'fresh',false,'reward',0,
      'found',(select count(*) from public.egg_finds where user_id=p_user),
      'total',(select count(*) from public.egg_catalog));
  end if;
  perform private.post_tx(p_user,c.reward,'bonus','egg:'||p_user||':'||p_egg,p_round,
    jsonb_build_object('kind','egg','egg',p_egg));
  select count(*) into n from public.egg_finds where user_id=p_user;
  if p_egg <> 'archeologist' and n = 25
     and not exists(select 1 from public.egg_finds where user_id=p_user and egg_id='archeologist') then
    final_result := private.egg_award(p_user,'archeologist',null);
    select count(*) into n from public.egg_finds where user_id=p_user;
  end if;
  return jsonb_build_object('ok',true,'fresh',true,'title',c.title,'reward',c.reward,
    'found',n,'total',(select count(*) from public.egg_catalog),
    'balance',(select balance from public.wallets where user_id=p_user),
    'final_awarded',coalesce((final_result->>'fresh')::boolean,false));
end $$;

-- Client-only discoveries explicitly enumerated; no caller-controlled server-verified IDs.
create or replace function public.rpc_egg_found(p_egg text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare me public.profiles;
begin
  me := private.caller();
  if p_egg in ('leet','error404','devil_dozen','seed_luzbet','night_backup','tv_word','archeologist')
    then return private.err('server_checked'); end if;
  if p_egg not in ('drop','select','logo','complaint','buh','not_found','sudo','footer_dot','shake','devtools')
    then return private.err('invalid_egg'); end if;
  return private.egg_award(me.id,p_egg);
end $$;
revoke all on function public.rpc_egg_found(text) from public,anon;
grant execute on function public.rpc_egg_found(text) to authenticated;

-- Server owns facts about completed rounds, their totals and seeds.
create or replace function public.rpc_egg_check(p_egg text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare me public.profiles; qualifies boolean := false;
begin
  me := private.caller();
  if p_egg = 'leet' then
    select exists(select 1 from public.casino_rounds where user_id=me.id and status::text='finished' and bet_total=1337) into qualifies;
  elsif p_egg = 'error404' then
    select exists(select 1 from public.casino_rounds where user_id=me.id and status::text='finished' and bet_total=404) into qualifies;
  elsif p_egg = 'seed_luzbet' then
    select exists(select 1 from public.fair_seeds where user_id=me.id and client_seed='luzbet') into qualifies;
  elsif p_egg = 'devil_dozen' then
    -- The straight line and stake must be on the SAME completed roulette round.
    -- State is checked server-side; never trust a client's claimed stake.
    select exists(
      select 1 from public.casino_rounds r
      where r.user_id=me.id and r.game_slug='roulette' and r.status::text='finished'
        and exists (
          select 1 from jsonb_array_elements(
            case when jsonb_typeof(to_jsonb(r.state)->'lines')='array'
              then to_jsonb(r.state)->'lines' else '[]'::jsonb end) b
          where lower(coalesce(b->>'t',''))='straight'
            and (b->>'a') ~ '^[0-9]+$' and (b->>'a')::int=13
            and b->'n'='[13]'::jsonb
        )) into qualifies;
  elsif p_egg = 'night_backup' then
    qualifies := (now() at time zone 'Asia/Nicosia')::time >= time '03:00'
      and (now() at time zone 'Asia/Nicosia')::time < time '03:10';
  else
    return private.err('server_checked');
  end if;
  if not qualifies then return private.err('not_earned'); end if;
  return private.egg_award(me.id,p_egg);
end $$;
revoke all on function public.rpc_egg_check(text) from public,anon,service_role;
grant execute on function public.rpc_egg_check(text) to authenticated;

create table if not exists private.egg_word_secret(
  singleton boolean primary key default true check(singleton),
  secret text not null
);
revoke all on private.egg_word_secret from public,anon,authenticated,service_role;
insert into private.egg_word_secret(singleton,secret)
values(true,encode(extensions.gen_random_bytes(32),'hex'))
on conflict(singleton) do nothing;

-- Secret never crosses the public RPC boundary. TV gets only today's word.
create or replace function private.egg_word_today(p_day date default (now() at time zone 'Asia/Nicosia')::date)
returns text language sql stable security definer set search_path to '' as $$
  select (array['АРХИВ','РЕПЛИКА','ИНДЕКС','БУНКЕР','КАРАНТИН','КОМИССИЯ',
                'ПРОТОКОЛ','ШКАФ','ОПЕРАЦИЯ','ТРИГГЕР','ОТЧЁТ','РЕЕСТР'])
   [1 + (('x'||substr(encode(extensions.digest(secret || ':' || p_day::text,'sha256'),'hex'),1,8))::bit(32)::bigint % 12)::int]
  from private.egg_word_secret where singleton
$$;
revoke all on function private.egg_word_today(date) from public,anon,authenticated,service_role;
create or replace function public.rpc_egg_word(p_word text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare me public.profiles;
begin
  me := private.caller();
  if upper(trim(coalesce(p_word,''))) <> private.egg_word_today() then return private.err('invalid_word'); end if;
  return private.egg_award(me.id,'tv_word');
end $$;
revoke all on function public.rpc_egg_word(text) from public,anon,service_role;
grant execute on function public.rpc_egg_word(text) to authenticated;

create or replace function private.egg_rank(p_n bigint)
returns text language sql immutable set search_path to '' as $$
  select case when p_n >= 26 then 'Главный археолог конторы'
    when p_n >= 18 then 'Хранитель запасников'
    when p_n >= 10 then 'Старший смотритель архива'
    when p_n >= 5 then 'Младший раскопщик'
    when p_n >= 1 then 'Стажёр-археолог'
    else 'Без допуска к раскопкам' end
$$;
create or replace function public.rpc_egg_journal()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare me public.profiles; n bigint;
begin
  me := private.caller();
  select count(*) into n from public.egg_finds where user_id=me.id;
  return jsonb_build_object('items',(
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',case when f.egg_id is not null then c.id end,
      'kind',c.kind,'level',c.level,'reward',c.reward,
      'title',case when f.egg_id is not null then c.title end,
      'found_at',f.found_at) order by c.sort),'[]'::jsonb)
    from public.egg_catalog c left join public.egg_finds f on f.egg_id=c.id and f.user_id=me.id),
    'found',n,'total',(select count(*) from public.egg_catalog),
    'earned',(select coalesce(sum(reward),0) from public.egg_finds where user_id=me.id),
    'title',private.egg_rank(n));
end $$;
revoke all on function public.rpc_egg_journal() from public,anon;
grant execute on function public.rpc_egg_journal() to authenticated;

create or replace function private.egg_board()
returns jsonb language sql stable security definer set search_path to '' as $$
  with scores as (
    select p.id,coalesce(nullif(trim(p.display_name),''),p.username::text) as name,
      count(f.egg_id) as found,coalesce(sum(f.reward),0) as earned,
      max(f.found_at) as last_found
    from public.profiles p
    left join public.egg_finds f on f.user_id=p.id
    where p.status <> 'disabled'
      and not exists(select 1 from public.tv_host_state h where h.user_id=p.id)
    group by p.id,p.display_name,p.username
  ) select coalesce(jsonb_agg(jsonb_build_object('name',name,'found',found,
      'earned',earned,'last_found',last_found,'title',private.egg_rank(found),
      'badge',case when found>=26 then '🏆' else '🥚' end)
      order by found desc,last_found asc nulls last,name),'[]'::jsonb) from scores
$$;
create or replace function public.rpc_egg_board()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  perform private.caller();
  return jsonb_build_object('players',private.egg_board(),
    'total',(select count(*) from public.egg_catalog));
end $$;
revoke all on function private.egg_board(),public.rpc_egg_board() from public,anon,service_role;
grant execute on function public.rpc_egg_board() to authenticated;

-- Keep the existing broadcast feed and enrich individual egg events with their ID.
create or replace function private.egg_feed() returns jsonb language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(x order by x->>'found_at'),'[]'::jsonb) from (
    select jsonb_build_object('id',md5(f.user_id::text||f.egg_id),
      'egg_id',f.egg_id,'name',coalesce(nullif(trim(p.display_name),''),p.username::text),
      'title',c.title,'kind',c.kind,'reward',f.reward,'found_at',f.found_at) x
    from public.egg_finds f
    join public.egg_catalog c on c.id=f.egg_id
    join public.profiles p on p.id=f.user_id
    where f.found_at>now()-interval '3 days' and p.status <> 'disabled'
      and not exists(select 1 from public.tv_host_state h where h.user_id=f.user_id)
    order by f.found_at desc limit 20) s
$$;
-- Add data to the existing settings object without changing broadcast decisions.
do $$
declare d text := pg_get_functiondef('private.tv_broadcast_tick(timestamptz)'::regprocedure);
  needle text := '''egg_feed'', private.tv_awards_feed()';
begin
  if position(needle in d)>0 then
    execute replace(d,needle,needle||', ''egg_word'', private.egg_word_today(), ''egg_board'', private.egg_board()');
  elsif position('''egg_feed'', private.egg_feed()' in d)>0 then
    execute replace(d,'''egg_feed'', private.egg_feed()',
      '''egg_feed'', private.egg_feed(), ''egg_word'', private.egg_word_today(), ''egg_board'', private.egg_board()');
  else
    raise notice 'Broadcast settings injection pattern not found; inspect the current tv_broadcast_tick definition';
  end if;
end $$;

-- Separate breaking-news queue, same editorial lock and scheduling constraints as the existing mandarin broadcast.
create or replace function private.egg_tv_breaking(t timestamptz default now()) returns boolean
language plpgsql security definer set search_path to '' as $$
declare ss public.tv_show_settings; c public.tv_broadcast_channel; w public.egg_finds;
  who text; v jsonb; d int; online boolean; msg text;
begin
  select * into ss from public.tv_show_settings where id;
  if ss is null or not ss.breaking_enabled or not private.tv_show_window(ss,t) then return false; end if;
  if not exists(select 1 from public.egg_finds where egg_id='archeologist' and tv_at is null) then return false; end if;
  perform private.tv_editorial_lock();
  select * into c from public.tv_broadcast_channel where id for update;
  if not c.enabled or c.control <> 'running' or c.current->>'kind'='breaking' then return false; end if;
  online := coalesce(c.public_last_seen_at>t-interval '30 seconds',false)
    or exists(select 1 from public.tv_broadcast_devices where revoked_at is null and expires_at>t and last_seen>t-interval '30 seconds');
  if not online then return false; end if;
  select f.* into w from public.egg_finds f join public.profiles p on p.id=f.user_id
    where f.egg_id='archeologist' and f.tv_at is null and p.status<>'disabled'
      and not exists(select 1 from public.tv_host_state h where h.user_id=f.user_id)
    order by f.found_at limit 1 for update of f skip locked;
  if w.user_id is null then return false; end if;
  select coalesce(nullif(trim(display_name),''),username::text) into who from public.profiles where id=w.user_id;
  d:=ss.breaking_seconds;
  msg:='Операция «Архив» завершена: 26 из 26 находок. Премия 5 000 ЛК. Бухгалтерия требует опечатать все раскопки.';
  v:=jsonb_build_object('id',gen_random_uuid(),'kind','breaking','duration',d,
    'started_at',t,'ends_at',t+make_interval(secs=>d),'test',false,
    'show',jsonb_build_object('title','Срочные новости','program','breaking',
      'intro','breaking-news','pose','awards','win',true,'amount','5 000',
      'game_name','Главный археолог','headline','Главный археолог: 26 из 26',
      'parts',jsonb_build_array(msg),'title_seconds',6,'part_seconds',d-6,'gap_seconds',0),
    'replay',null,
    'office',case when ss.show_names and who is not null then jsonb_build_object('name',who) else null end,
    'script',jsonb_build_object('program','breaking','fiction',false,
       'headline','Главный археолог: 26 из 26','body',msg,'ticker','Срочно · архив'));
  insert into public.tv_broadcast_history(id,kind,source,started_at,duration_seconds,result)
    values((v->>'id')::uuid,'breaking','eggs',t,d,'started');
  if c.current->>'kind'='news' and c.suspended is null then
    update public.tv_broadcast_history set interruptions=interruptions+1,result='interrupted' where id=(c.current->>'id')::uuid;
  else perform private.tv_show_close(c.current,t,'completed'); end if;
  update public.tv_broadcast_channel set
    suspended=case when current->>'kind'='news' and suspended is null
      then current||jsonb_build_object('remaining',greatest(1,ceil(extract(epoch from (current->>'ends_at')::timestamptz-t))::int)) else suspended end,
    current=v,version=version+1,updated_at=t where id;
  update public.egg_finds set tv_at=t where user_id=w.user_id and egg_id=w.egg_id;
  return true;
end $$;
create or replace function public.egg_tv_cron() returns boolean language plpgsql security definer set search_path to '' as $$
begin return private.egg_tv_breaking(); end $$;
revoke all on function private.egg_tv_breaking(timestamptz), public.egg_tv_cron() from public,anon,authenticated,service_role;
do $$ begin
  if exists(select 1 from pg_extension where extname='pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname='luzbet-eggs-tv';
    perform cron.schedule('luzbet-eggs-tv','* * * * *','select public.egg_tv_cron();');
  end if;
end $$;

-- Existing hunt page automatically enumerates the expanded catalogue.
-- Count only eligible finders; preserve the existing mandarin integration.
create or replace function public.rpc_egg_hunt()
returns jsonb language plpgsql stable security definer set search_path to '' as $hunt$
declare me public.profiles;
begin
  me := private.caller();
  return jsonb_build_object(
    'items',(select coalesce(jsonb_agg(jsonb_build_object(
      'id',c.id,'kind',c.kind,'level',c.level,'title',c.title,'reward',c.reward,
      'mine',exists(select 1 from public.egg_finds f where f.egg_id=c.id and f.user_id=me.id),
      'finders',(select count(*) from public.egg_finds f join public.profiles p on p.id=f.user_id
         where f.egg_id=c.id and p.status<>'disabled'
           and not exists(select 1 from public.tv_host_state h where h.user_id=f.user_id)),
      'first',(select coalesce(nullif(trim(p.display_name),''),p.username::text)
         from public.egg_finds f join public.profiles p on p.id=f.user_id
         where f.egg_id=c.id and p.status<>'disabled'
           and not exists(select 1 from public.tv_host_state h where h.user_id=f.user_id)
         order by f.found_at limit 1)) order by c.sort),'[]'::jsonb) from public.egg_catalog c),
    'found',(select count(*) from public.egg_finds where user_id=me.id),
    'total',(select count(*) from public.egg_catalog),
    'earned',(select coalesce(sum(reward),0) from public.egg_finds where user_id=me.id),
    'pool',(select coalesce(sum(reward),0) from public.egg_catalog),
    'mandarins',private.egg_hunt_mandarins(me.id),
    'leaders',(select coalesce(jsonb_agg(l.x order by l.rn),'[]'::jsonb) from (
      select jsonb_build_object('name',coalesce(nullif(trim(p.display_name),''),p.username::text),
        'n',count(*),'sum',sum(f.reward)) x,
        row_number() over(order by count(*) desc,min(f.found_at)) rn
      from public.egg_finds f join public.profiles p on p.id=f.user_id
      where p.status<>'disabled'
        and not exists(select 1 from public.tv_host_state h where h.user_id=f.user_id)
      group by p.id,p.display_name,p.username
      order by count(*) desc,min(f.found_at) limit 5) l));
end $hunt$;
revoke all on function public.rpc_egg_hunt() from public,anon,service_role;
grant execute on function public.rpc_egg_hunt() to authenticated;

notify pgrst,'reload schema';
