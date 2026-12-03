-- LuzBet: награды за пасхалки и редкие события + показ находок на LuzBet TV (2026-12-03).
-- • Каталог: 5 пасхалок сайта и 9 редких событий, у каждой — своя награда (от 500 ЛК).
-- • Пасхалки сайта засчитывает rpc_egg_found (один раз на игрока).
-- • Редкое событие решает сервер: раунд «редкий», если sha256(id раунда) % 500 = 0. Это зависит только
--   от случайного id раунда и не меняет ни исход, ни выплату. Награда — триггером при завершении раунда.
-- • Начисление — отдельная запись в журнале денег (bonus / kind=egg), повторно не платится.
-- • Лента последних находок — в settings эфира (egg_feed) для плашки на телевизоре.

create table if not exists public.egg_catalog (
  id text primary key,
  title text not null,
  kind text not null check (kind in ('egg', 'rare')),
  reward bigint not null check (reward > 0),
  sort int not null
);
alter table public.egg_catalog enable row level security;
revoke all on public.egg_catalog from anon, authenticated;

insert into public.egg_catalog (id, title, kind, reward, sort) values
  ('drop', 'Хулиган базы данных', 'egg', 500, 1),
  ('select', 'Аналитик без допуска', 'egg', 500, 2),
  ('logo', 'Дятел-любитель', 'egg', 500, 3),
  ('complaint', 'Профессиональный жалобщик', 'egg', 750, 4),
  ('buh', 'Заместитель главбуха', 'egg', 1000, 5),
  ('rare_roulette', 'Шарик пробил экран', 'rare', 1000, 11),
  ('rare_crash', 'Ракета вышла на орбиту', 'rare', 1000, 12),
  ('rare_bj', 'Дилер ушёл на перекур', 'rare', 1000, 13),
  ('rare_dice', 'Кубик встал на ребро', 'rare', 1000, 14),
  ('rare_mines', 'Сапёр вынес бомбу', 'rare', 1000, 15),
  ('rare_slots', 'Автомат выдал чек', 'rare', 1000, 16),
  ('rare_plinko', 'Шариковый дождь', 'rare', 1000, 17),
  ('rare_hl', 'Колода взорвалась', 'rare', 1000, 18),
  ('rare_horse', 'Лошадь перепутала направление', 'rare', 1000, 19)
on conflict (id) do update set title = excluded.title, kind = excluded.kind, reward = excluded.reward, sort = excluded.sort;

create table if not exists public.egg_finds (
  user_id uuid not null references public.profiles(id),
  egg_id text not null references public.egg_catalog(id),
  found_at timestamptz not null default now(),
  reward bigint not null,
  round_id uuid,
  primary key (user_id, egg_id)
);
alter table public.egg_finds enable row level security;
revoke all on public.egg_finds from anon, authenticated;

-- Единственная точка начисления.
create or replace function private.egg_award(p_user uuid, p_egg text, p_round uuid default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare c public.egg_catalog; n int;
begin
  select * into c from public.egg_catalog where id = p_egg;
  if c.id is null then return jsonb_build_object('ok', false, 'error', 'unknown_egg'); end if;
  if not exists (select 1 from public.profiles where id = p_user and status <> 'disabled')
     or exists (select 1 from public.tv_host_state where user_id = p_user) then
    return jsonb_build_object('ok', false, 'error', 'not_eligible');
  end if;
  insert into public.egg_finds (user_id, egg_id, reward, round_id) values (p_user, p_egg, c.reward, p_round)
  on conflict do nothing;
  if not found then
    return jsonb_build_object('ok', true, 'fresh', false, 'reward', 0,
      'found', (select count(*) from public.egg_finds where user_id = p_user), 'total', (select count(*) from public.egg_catalog));
  end if;
  perform private.post_tx(p_user, c.reward, 'bonus', 'egg:' || p_user || ':' || p_egg, p_round,
    jsonb_build_object('kind', 'egg', 'egg', p_egg));
  select count(*) into n from public.egg_finds where user_id = p_user;
  return jsonb_build_object('ok', true, 'fresh', true, 'reward', c.reward, 'title', c.title,
    'found', n, 'total', (select count(*) from public.egg_catalog),
    'balance', (select balance from public.wallets where user_id = p_user));
end $$;

-- Пасхалки сайта (только kind = 'egg').
create or replace function public.rpc_egg_found(p_egg text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare me public.profiles;
begin
  me := private.caller();
  if not exists (select 1 from public.egg_catalog where id = p_egg and kind = 'egg') then
    return private.err('invalid_egg');
  end if;
  return private.egg_award(me.id, p_egg);
end $$;
revoke all on function public.rpc_egg_found(text) from public, anon;
grant execute on function public.rpc_egg_found(text) to authenticated;

-- Мой журнал: все позиции каталога, у ненайденных — только награда.
create or replace function public.rpc_egg_journal()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare me public.profiles;
begin
  me := private.caller();
  return jsonb_build_object('items', (select coalesce(jsonb_agg(jsonb_build_object(
      'id', case when f.egg_id is not null then c.id end, 'kind', c.kind, 'reward', c.reward,
      'title', case when f.egg_id is not null then c.title end, 'found_at', f.found_at) order by c.sort), '[]')
    from public.egg_catalog c left join public.egg_finds f on f.egg_id = c.id and f.user_id = me.id),
    'found', (select count(*) from public.egg_finds where user_id = me.id),
    'total', (select count(*) from public.egg_catalog),
    'earned', (select coalesce(sum(reward), 0) from public.egg_finds where user_id = me.id));
end $$;
revoke all on function public.rpc_egg_journal() from public, anon;
grant execute on function public.rpc_egg_journal() to authenticated;

-- Редкий раунд: 1 из 500 по id раунда.
create or replace function private.egg_rare(p_round uuid) returns boolean language sql immutable set search_path to '' as $$
  select ((('x' || substr(encode(extensions.digest(p_round::text, 'sha256'), 'hex'), 1, 8))::bit(32)::bigint) % 500) = 0
$$;
create or replace function private.egg_rare_id(p_game text) returns text language sql immutable set search_path to '' as $$
  select 'rare_' || case p_game when 'blackjack' then 'bj' when 'businka_slots' then 'slots' when 'higher_lower' then 'hl' else p_game end
$$;

create or replace function private.round_public(r casino_rounds)
 returns jsonb language sql stable security definer set search_path to ''
as $function$
  select jsonb_build_object(
    'id', r.id, 'game', r.game_slug, 'rules', r.rule_version_id, 'status', r.status,
    'bet', r.bet_total, 'payout', r.payout, 'state', r.state,
    'seedId', r.seed_id, 'nonce', r.nonce, 'clientSeed', r.client_seed, 'serverSeedHash', r.server_seed_hash,
    'createdAt', r.created_at, 'finishedAt', r.finished_at,
    'rare', r.status::text = 'finished' and private.egg_rare(r.id),
    'balance', (select balance from public.wallets where user_id = r.user_id))
$function$;

create or replace function private.egg_round_finished() returns trigger language plpgsql security definer set search_path to '' as $$
begin
  if new.status::text = 'finished' and old.status::text <> 'finished' and private.egg_rare(new.id) then
    perform private.egg_award(new.user_id, private.egg_rare_id(new.game_slug), new.id);
  end if;
  return null;
end $$;
create trigger casino_rounds_egg_rare after update of status on public.casino_rounds
  for each row execute function private.egg_round_finished();

-- Лента находок для телевизора (последние 20 за 3 дня).
create or replace function private.egg_feed() returns jsonb language sql stable security definer set search_path to '' as $$
  select coalesce(jsonb_agg(x order by x->>'found_at'), '[]') from (
    select jsonb_build_object('id', md5(f.user_id::text || f.egg_id), 'name', coalesce(nullif(trim(p.display_name), ''), p.username::text),
      'title', c.title, 'kind', c.kind, 'reward', f.reward, 'found_at', f.found_at) x
    from public.egg_finds f join public.egg_catalog c on c.id = f.egg_id join public.profiles p on p.id = f.user_id
    where f.found_at > now() - interval '3 days' and p.status <> 'disabled'
    order by f.found_at desc limit 20) s
$$;

do $$
declare d text := pg_get_functiondef('private.tv_broadcast_tick(timestamptz)'::regprocedure);
  old text := '''host'', private.tv_host_stats());';
begin
  if position(old in d) = 0 then raise exception 'tv_broadcast_tick: fragment not found'; end if;
  execute replace(d, old, '''host'', private.tv_host_stats(), ''egg_feed'', private.egg_feed());');
end $$;
