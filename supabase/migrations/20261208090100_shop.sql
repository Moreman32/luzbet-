-- Keep the existing ledger and extend its sign invariant to shop debits.
alter table public.wallet_transactions
  drop constraint wallet_tx_sign,
  add constraint wallet_tx_sign check (
    (type in ('bet', 'shop') and amount < 0) or
    (type in ('opening','payout','refund','bonus','cashback','jackpot','achievement') and amount > 0) or
    type = 'admin_adjustment'
  );

create table public.shop_items (
  id text primary key,
  kind text not null check (kind in ('frame','badge','title','background','service')),
  title text not null,
  description text not null,
  price bigint not null check (price between 1 and 1000000000000),
  asset text,
  sort int not null default 0,
  enabled boolean not null default true,
  available_from timestamptz,
  available_until timestamptz,
  stock int check (stock >= 0),
  meta jsonb not null default '{}',
  check (available_from < available_until)
);
create table public.shop_owned (
  user_id uuid references public.profiles(id),
  item_id text references public.shop_items(id),
  bought_at timestamptz not null default now(),
  price_paid bigint not null check (price_paid > 0),
  gift_from uuid references public.profiles(id),
  tx_id bigint not null unique references public.wallet_transactions(id),
  primary key(user_id, item_id)
);
create table public.shop_equipped (
  user_id uuid primary key references public.profiles(id),
  frame text references public.shop_items(id),
  badge text references public.shop_items(id),
  title text references public.shop_items(id),
  background text references public.shop_items(id)
);
create table public.shop_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  item_id text not null references public.shop_items(id),
  target_user uuid references public.profiles(id),
  payload text,
  status text not null default 'queued' check (status in ('queued','airing','aired','removed','refunded','expired')),
  created_at timestamptz not null default now(),
  removed_by uuid references public.profiles(id),
  removed_at timestamptz,
  aired_at timestamptz,
  tv_id uuid,
  tx_id bigint not null unique references public.wallet_transactions(id),
  refund_tx_id bigint unique references public.wallet_transactions(id),
  duration_seconds int,
  shown_since timestamptz,
  shown_seconds numeric not null default 0,
  expires_at timestamptz
);
create index shop_orders_queue on public.shop_orders(item_id, status, created_at, id) where status in ('queued','airing');
create index shop_orders_user on public.shop_orders(user_id, created_at desc);
create index shop_owned_recent on public.shop_owned(bought_at desc);

alter table public.shop_items enable row level security;
alter table public.shop_owned enable row level security;
alter table public.shop_equipped enable row level security;
alter table public.shop_orders enable row level security;
revoke all on public.shop_items, public.shop_owned, public.shop_equipped, public.shop_orders from public, anon, authenticated;

create function private.shop_is_host(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from public.tv_host_state where user_id = p_user)
$$;

create function private.shop_cosmetics(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce((select jsonb_object_agg(i.kind, jsonb_build_object('id', i.id, 'asset', i.asset, 'title', i.title))
    from public.shop_equipped e join public.shop_items i on i.id in (e.frame,e.badge,e.title,e.background)
    where e.user_id = p_user), '{}')
$$;

create function public.rpc_shop_cosmetics(p_users uuid[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.caller();
  if cardinality(p_users) > 200 then return private.err('shop_batch_limit'); end if;
  return coalesce((select jsonb_object_agg(u, private.shop_cosmetics(u)) from unnest(p_users) u where u is not null), '{}');
end $$;

create function private.shop_person(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', id, 'name', display_name, 'username', username,
    'cosmetics', private.shop_cosmetics(id)) from public.profiles where id = p_user
$$;

create function public.rpc_shop_catalog() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me public.profiles := private.caller();
begin
  if private.shop_is_host(me.id) then return private.err('shop_host'); end if;
  return jsonb_build_object(
    'server_time', now(),
    'balance', (select balance from public.wallets where user_id = me.id),
    'equipped', private.shop_cosmetics(me.id),
    'items', (select coalesce(jsonb_agg(to_jsonb(i) || jsonb_build_object(
      'owned', o.user_id is not null, 'on_sale', i.enabled and coalesce(i.stock <> 0, true)
        and coalesce(i.available_from <= now(), true) and coalesce(i.available_until > now(), true))
      order by i.sort, i.id), '[]')
      from public.shop_items i left join public.shop_owned o on o.item_id = i.id and o.user_id = me.id
      where o.user_id is not null or (i.enabled and coalesce(i.available_from <= now(), true) and coalesce(i.available_until > now(), true))),
    'players', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', display_name, 'username', username)
      order by display_name, username), '[]') from public.profiles where status = 'active' and id <> me.id),
    'gifts', (select coalesce(jsonb_agg(g order by g.bought_at desc), '[]') from (
      select o.item_id, o.bought_at, o.tx_id, i.title, p.display_name as sender
      from public.shop_owned o join public.shop_items i on i.id = o.item_id join public.profiles p on p.id = o.gift_from
      where o.user_id = me.id order by o.bought_at desc limit 30) g),
    'orders', (select coalesce(jsonb_agg(o order by o.created_at desc), '[]') from (
      select o.id, o.item_id, i.title, o.payload, o.status, o.created_at, o.aired_at, o.refund_tx_id, p.display_name as target
      from public.shop_orders o join public.shop_items i on i.id = o.item_id left join public.profiles p on p.id = o.target_user
      where o.user_id = me.id order by o.created_at desc limit 100) o)
  );
end $$;

create function public.rpc_shop_buy(p_item text, p_target uuid default null, p_payload text default null, p_key text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.caller();
  i public.shop_items;
  tx public.wallet_transactions;
  recipient uuid := coalesce(p_target, me.id);
  body text;
  order_id uuid;
  request jsonb;
  ledger_key text;
  funds bigint;
  max_chars int;
begin
  if private.shop_is_host(me.id) then return private.err('shop_host'); end if;
  if p_key is null or p_key !~ '^[A-Za-z0-9_-]{8,100}$' then return private.err('shop_key'); end if;
  if p_payload ~ U&'[\0001-\001F\007F-\009F\2028\2029]' then return private.err('shop_text'); end if;
  body := nullif(btrim(p_payload, U&' \00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\202F\205F\3000'), '');
  request := jsonb_build_object('item', p_item, 'target', p_target, 'payload', body);
  ledger_key := 'shop:' || me.id || ':' || p_key;

  -- Item locks serialize limited stock and the same gift from different buyers.
  select * into i from public.shop_items where id = p_item for update;
  select balance into funds from public.wallets where user_id = me.id for update;
  if funds is null then return private.err('wallet_not_found'); end if;
  select * into tx from public.wallet_transactions where idempotency_key = ledger_key;
  if found then
    if tx.metadata - 'order' <> request then return private.err('shop_key'); end if;
    return jsonb_build_object('ok', true, 'balance', funds, 'order', tx.metadata->'order');
  end if;
  if i.id is null or not i.enabled or i.stock = 0 or i.available_from > now() or i.available_until <= now() then
    return private.err('shop_unavailable');
  end if;
  if p_target is not null and (p_target = me.id or not exists (
    select from public.profiles where id = p_target and status = 'active'
  )) then return private.err('shop_target'); end if;

  if i.kind = 'service' then
    if (i.id = 'svc-shoutout') <> (p_target is not null) then return private.err('shop_target'); end if;
    max_chars := (i.meta->>'max_chars')::int;
    if max_chars is not null then
      if body is null or char_length(body) > max_chars then return private.err('shop_text'); end if;
    elsif i.meta ? 'options' then
      if body is null or not exists (select from jsonb_array_elements(i.meta->'options') x where x->>'id' = body) then
        return private.err('shop_option');
      end if;
    elsif body is not null then
      return private.err('shop_option');
    end if;
    order_id := gen_random_uuid();
  else
    if body is not null then return private.err('shop_option'); end if;
    if exists (select from public.shop_owned where user_id = recipient and item_id = i.id) then
      return private.err('shop_owned');
    end if;
  end if;
  if funds < i.price then return private.err('insufficient_funds'); end if;

  tx := private.post_tx(me.id, -i.price, 'shop', ledger_key, null, request || jsonb_build_object('order', order_id));
  if i.kind = 'service' then
    insert into public.shop_orders(id, user_id, item_id, target_user, payload, tx_id)
    values (order_id, me.id, i.id, p_target, body, tx.id);
  else
    insert into public.shop_owned(user_id, item_id, price_paid, gift_from, tx_id)
    values (recipient, i.id, i.price, case when p_target is not null then me.id end, tx.id);
  end if;
  if i.stock is not null then update public.shop_items set stock = stock - 1 where id = i.id; end if;
  return jsonb_build_object('ok', true, 'balance', tx.balance_after, 'order', order_id);
end $$;

create function public.rpc_shop_equip(p_kind text, p_item text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := private.caller();
begin
  if private.shop_is_host(me.id) then return private.err('shop_host'); end if;
  if p_kind is null or p_kind not in ('frame','badge','title','background') then return private.err('shop_kind'); end if;
  if p_item is not null and not exists (
    select from public.shop_owned o join public.shop_items i on i.id = o.item_id
    where o.user_id = me.id and o.item_id = p_item and i.kind = p_kind
  ) then return private.err('shop_equip'); end if;
  insert into public.shop_equipped(user_id) values (me.id) on conflict do nothing;
  update public.shop_equipped set frame = case when p_kind = 'frame' then p_item else frame end,
    badge = case when p_kind = 'badge' then p_item else badge end,
    title = case when p_kind = 'title' then p_item else title end,
    background = case when p_kind = 'background' then p_item else background end
  where user_id = me.id;
  return jsonb_build_object('ok', true, 'equipped', private.shop_cosmetics(me.id));
end $$;

create function private.shop_refund(o public.shop_orders) returns bigint
language plpgsql security definer set search_path = '' as $$
declare tx public.wallet_transactions;
begin
  select * into strict tx from public.wallet_transactions where id = o.tx_id;
  tx := private.post_tx(o.user_id, -tx.amount, 'refund', 'shop-refund:' || o.id, null,
    jsonb_build_object('order', o.id, 'item', o.item_id));
  return tx.id;
end $$;

create function public.rpc_admin_shop_orders(p_status text default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_staff('admin');
  return coalesce((select jsonb_agg(o order by o.created_at desc) from (
    select o.*, i.title, -tx.amount as price, p.display_name as author, p.username as author_username, q.display_name as target, q.username as target_username
    from public.shop_orders o join public.shop_items i on i.id = o.item_id
    join public.profiles p on p.id = o.user_id left join public.profiles q on q.id = o.target_user
    join public.wallet_transactions tx on tx.id = o.tx_id
    where p_status is null or o.status = p_status
    order by o.created_at desc limit 150) o), '[]');
end $$;

create function public.rpc_admin_shop_remove(p_order uuid, p_refund boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := private.require_staff('admin'); before_ public.shop_orders; after_ public.shop_orders;
begin
  -- Same ordering as the scheduler: channel, order, wallet.
  perform private.tv_editorial_lock();
  select * into before_ from public.shop_orders where id = p_order for update;
  if before_.id is null or before_.status not in ('queued','airing') then return private.err('shop_order_closed'); end if;
  update public.shop_orders set status = case when p_refund then 'refunded' else 'removed' end,
    removed_by = me.id, removed_at = now(), refund_tx_id = case when p_refund then private.shop_refund(before_) end
  where id = p_order returning * into after_;
  update public.tv_broadcast_channel
  set current = case when current->'show'->>'shop_order' = p_order::text then null else current end,
      suspended = case when suspended->'show'->>'shop_order' = p_order::text then null else suspended end,
      version = version + 1
  where id and (current->'show'->>'shop_order' = p_order::text or suspended->'show'->>'shop_order' = p_order::text);
  if before_.tv_id is not null and before_.item_id in ('svc-studio','svc-joke-topic') then
    update public.tv_broadcast_channel set
      current = case when current->>'id' = before_.tv_id::text then null else current end,
      suspended = case when suspended->>'id' = before_.tv_id::text then null else suspended end,
      version = version + 1
    where id and (current->>'id' = before_.tv_id::text or suspended->>'id' = before_.tv_id::text);
  end if;
  update public.tv_broadcast_history set ended_at = now(), result = 'cancelled'
  where id = before_.tv_id and ended_at is null and before_.item_id in ('svc-shoutout','svc-studio','svc-joke-topic');
  insert into public.admin_audit_log(actor_id, action, entity, entity_id, before, after)
  values (me.id, 'shop_remove', 'shop_order', p_order::text, to_jsonb(before_), to_jsonb(after_));
  return jsonb_build_object('ok', true, 'status', after_.status);
end $$;

create function public.rpc_admin_shop_items() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_staff('admin');
  return jsonb_build_object(
    'items', (select jsonb_agg(i order by i.sort, i.id) from public.shop_items i),
    'daily', (select coalesce(jsonb_agg(d order by d.day desc), '[]') from (
      select (created_at at time zone 'Asia/Nicosia')::date as day,
        coalesce(-sum(amount) filter (where type = 'shop'), 0) as gross,
        coalesce(sum(amount) filter (where type = 'refund'), 0) as refunds
      from public.wallet_transactions where created_at > now() - interval '30 days'
        and (type = 'shop' or idempotency_key like 'shop-refund:%') group by 1
    ) d),
    'top', (select coalesce(jsonb_agg(d order by d.sales desc, d.item), '[]') from (
      select metadata->>'item' as item, count(*) as sales
      from public.wallet_transactions where type = 'shop' group by 1 order by 2 desc, 1 limit 10
    ) d),
    'refunded', (select coalesce(sum(amount), 0) from public.wallet_transactions where idempotency_key like 'shop-refund:%')
  );
end $$;

create function public.rpc_admin_shop_item_save(p_item text, p_price bigint, p_enabled boolean,
  p_from timestamptz default null, p_until timestamptz default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := private.require_staff('admin'); before_ public.shop_items; after_ public.shop_items;
begin
  if p_price is null or p_price not between 1 and 1000000000000 or p_enabled is null or p_from >= p_until then
    return private.err('shop_item_settings');
  end if;
  select * into before_ from public.shop_items where id = p_item for update;
  if not found then return private.err('shop_unavailable'); end if;
  update public.shop_items set price = p_price, enabled = p_enabled, available_from = p_from, available_until = p_until
  where id = p_item returning * into after_;
  insert into public.admin_audit_log(actor_id, action, entity, entity_id, before, after)
  values (me.id, 'shop_item_save', 'shop_item', p_item, to_jsonb(before_), to_jsonb(after_));
  return jsonb_build_object('ok', true);
end $$;

revoke all on function private.shop_is_host(uuid), private.shop_cosmetics(uuid), private.shop_person(uuid),
  private.shop_refund(public.shop_orders) from public, anon, authenticated;
revoke all on function public.rpc_shop_catalog(), public.rpc_shop_cosmetics(uuid[]),
  public.rpc_shop_buy(text,uuid,text,text), public.rpc_shop_equip(text,text),
  public.rpc_admin_shop_orders(text), public.rpc_admin_shop_remove(uuid,boolean), public.rpc_admin_shop_items(),
  public.rpc_admin_shop_item_save(text,bigint,boolean,timestamptz,timestamptz) from public, anon;
grant execute on function public.rpc_shop_catalog(), public.rpc_shop_cosmetics(uuid[]),
  public.rpc_shop_buy(text,uuid,text,text), public.rpc_shop_equip(text,text),
  public.rpc_admin_shop_orders(text), public.rpc_admin_shop_remove(uuid,boolean), public.rpc_admin_shop_items(),
  public.rpc_admin_shop_item_save(text,bigint,boolean,timestamptz,timestamptz) to authenticated;

-- Count elapsed time inside the existing Nicosia broadcast schedule.
create function private.shop_air_seconds(ss public.tv_show_settings, a timestamptz, b timestamptz)
returns numeric language sql stable security definer set search_path = '' as $$
  select coalesce(sum(greatest(0, extract(epoch from
    least(b, (d + make_interval(hours => ss.ends + 1)) at time zone 'Asia/Nicosia') -
    greatest(a, (d + make_interval(hours => ss.starts)) at time zone 'Asia/Nicosia')))), 0)
  from generate_series(date_trunc('day', a at time zone 'Asia/Nicosia'),
    date_trunc('day', b at time zone 'Asia/Nicosia'), interval '1 day') d
  where extract(isodow from d)::int = any(ss.weekdays)
$$;

create function private.shop_expire(ss public.tv_show_settings, t timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.shop_orders;
begin
  for o in select * from public.shop_orders x where status = 'queued' and created_at <= t - interval '2 hours'
    and private.shop_air_seconds(ss, x.created_at, t) >= 7200 order by user_id, id for update loop
    update public.shop_orders set status = 'expired', refund_tx_id = private.shop_refund(o) where id = o.id;
  end loop;
end $$;

create function private.shop_office_online(t timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from public.tv_broadcast_devices
    where revoked_at is null and expires_at > t and last_seen > t - interval '30 seconds')
$$;

create function private.shop_on_air(o public.shop_orders) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', o.id, 'payload', o.payload, 'author', private.shop_person(o.user_id),
    'target', private.shop_person(o.target_user), 'started_at', o.aired_at, 'expires_at', o.expires_at)
$$;

create function private.shop_shoutout(ss public.tv_show_settings, t timestamptz) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o public.shop_orders; fid uuid := gen_random_uuid();
begin
  if exists (select from public.tv_broadcast_history where source = 'shop_shoutout' and started_at > t - interval '10 minutes')
    or not private.tv_show_window(ss, t + interval '25 seconds') then return null; end if;
  select * into o from public.shop_orders where item_id = 'svc-shoutout' and status = 'queued' and created_at <= t
  order by created_at, id limit 1 for update;
  if not found then return null; end if;
  update public.shop_orders set status = 'airing', aired_at = t, tv_id = fid where id = o.id returning * into o;
  return jsonb_build_object('id', fid, 'kind', 'news', 'duration', 25, 'started_at', t, 'ends_at', t + interval '25 seconds',
    'show', jsonb_build_object('shoutout', private.shop_on_air(o), 'shop_order', o.id,
      'title', 'Привет в эфир', 'headline', 'ПРИВЕТ В ЭФИР', 'program', 'news', 'intro', 'news', 'pose', 'desk',
      'parts', jsonb_build_array(o.payload), 'title_seconds', 3, 'part_seconds', 22, 'gap_seconds', 0),
    'script', jsonb_build_object('program', 'news', 'fiction', false, 'headline', 'Привет в эфир', 'body', o.payload, 'ticker', 'Привет в эфир'));
end $$;

create function private.shop_tv_settings(ss public.tv_show_settings, t timestamptz, dashboard boolean, online boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare o public.shop_orders; k text; airtime int; inside boolean := private.tv_show_window(ss, t);
begin
  update public.shop_orders set status = 'aired'
  where status = 'airing' and (
    (tv_id is not null and exists (select from public.tv_broadcast_history h where h.id = tv_id and h.ended_at is not null))
    or (expires_at is not null and expires_at <= t)
  );
  update public.shop_orders set status = 'aired' where item_id = 'svc-ticker' and status = 'airing'
    and private.shop_air_seconds(ss, aired_at, t) >= duration_seconds;
  -- Pause a portrait across news/quiz interruptions or the end of the office window.
  if not (inside and dashboard and online) then
    update public.shop_orders set shown_seconds = shown_seconds + greatest(0, extract(epoch from t - shown_since)),
      shown_since = null, expires_at = null where item_id = 'svc-portrait' and status = 'airing' and shown_since is not null;
  end if;
  if not inside or not online then return '{}'::jsonb; end if;

  update public.shop_orders set status = 'airing', aired_at = t, duration_seconds = 3600
  where item_id = 'svc-ticker' and status = 'queued' and created_at <= t;

  if dashboard then
    update public.shop_orders set shown_since = t,
      expires_at = t + make_interval(secs => greatest(0, duration_seconds - shown_seconds)::double precision)
    where item_id = 'svc-portrait' and status = 'airing' and shown_since is null;
    foreach k in array array['svc-portrait','svc-gag'] loop
      if exists (select from public.shop_orders where item_id = k and status = 'airing') then continue; end if;
      select * into o from public.shop_orders where item_id = k and status = 'queued' and created_at <= t
      order by created_at, id limit 1 for update;
      if not found then continue; end if;
      airtime := case k when 'svc-portrait' then 600 else 12 end;
      if not private.tv_show_window(ss, t + make_interval(secs => airtime)) then continue; end if;
      update public.shop_orders set status = 'airing', aired_at = t, duration_seconds = airtime,
        shown_since = case when k = 'svc-portrait' then t end, expires_at = t + make_interval(secs => airtime) where id = o.id;
    end loop;
  end if;

  return jsonb_build_object('ticker_custom', (select coalesce(jsonb_agg(private.shop_on_air(x) order by aired_at, id), '[]')
    from public.shop_orders x where item_id = 'svc-ticker' and status = 'airing'),
    'shop_gags', case when dashboard then (select jsonb_agg(private.shop_on_air(x)) from public.shop_orders x
      where item_id = 'svc-gag' and status = 'airing') end,
    'shop_portrait', case when dashboard then (select private.shop_on_air(x) from public.shop_orders x
      where item_id = 'svc-portrait' and status = 'airing' limit 1) end);
end $$;

-- Existing library chooser also supports a program when called from the shop.
do $$
declare d text := pg_get_functiondef('private.tv_show_from_library()'::regprocedure);
  needle text := 'and not private.tv_show_has_cat';
begin
  if position(needle in d) = 0 then raise exception 'tv_show_from_library: shop integration point missing'; end if;
  execute replace(replace(d, 'tv_show_from_library()', 'tv_show_from_library(p_program text)'), needle,
    'and coalesce(x.data->''script''->>''program'', ''news'') = p_program ' || needle);
end $$;

create function private.shop_pick_joke(t timestamptz) returns public.tv_show_jokes
language plpgsql security definer set search_path = '' as $$
declare o public.shop_orders; j public.tv_show_jokes; jid uuid; ss public.tv_show_settings;
begin
  select * into ss from public.tv_show_settings where id;
  if not private.tv_show_window(ss, t) or not private.shop_office_online(t) then return null; end if;
  select * into o from public.shop_orders where item_id = 'svc-joke-topic' and status = 'queued' and created_at <= t
  order by created_at, id limit 1 for update;
  if not found then return null; end if;
  select * into j from public.tv_show_jokes where program = o.payload and status = 'ready'
  order by (source = 'ai') desc, created_at limit 1 for update skip locked;
  if j.id is null then
    jid := private.tv_show_from_library(o.payload);
    select * into j from public.tv_show_jokes where id = jid;
  end if;
  return j;
end $$;

create function private.shop_joke_frame(v jsonb, j public.tv_show_jokes, t timestamptz) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o public.shop_orders; k text; credits jsonb := '[]'; ss public.tv_show_settings;
begin
  select * into ss from public.tv_show_settings where id;
  if not private.tv_show_window(ss, t) or not private.shop_office_online(t) then return v; end if;
  foreach k in array array['svc-studio','svc-joke-topic'] loop
    select * into o from public.shop_orders where item_id = k and status = 'queued' and created_at <= t
    order by created_at, id limit 1 for update;
    if not found or (k = 'svc-joke-topic' and o.payload <> j.program) then continue; end if;
    update public.shop_orders set status = 'airing', aired_at = t, tv_id = (v->>'id')::uuid where id = o.id returning * into o;
    credits := credits || jsonb_build_array(private.shop_on_air(o) || jsonb_build_object('kind', k));
    if k = 'svc-studio' then v := jsonb_set(v, '{show,studio}', to_jsonb(o.payload)); end if;
  end loop;
  if credits = '[]' then return v; end if;
  return jsonb_set(v, '{show,shop_credits}', credits);
end $$;

create function private.shop_public_tv(settings jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select (settings - 'ticker_custom' - 'shop_gags' - 'shop_portrait') ||
    jsonb_build_object('challenge', case when jsonb_typeof(settings->'challenge') = 'object'
      then (settings->'challenge') - 'winner_person' - 'winner' end,
      'egg_feed', coalesce((select jsonb_agg(e - 'author' - 'recipient' - 'cosmetics' - 'username' - 'user_id'
      - 'name' order by n) from jsonb_array_elements(settings->'egg_feed') with ordinality x(e,n)), '[]'),
      'egg_board', coalesce((select jsonb_agg(e - 'author' - 'cosmetics' - 'username' - 'user_id' - 'name' order by n)
      from jsonb_array_elements(settings->'egg_board') with ordinality x(e,n)), '[]'),
      'quiz', case when settings->'quiz'->'winners' <> 'null' then jsonb_set(settings->'quiz', '{winners}', coalesce((
        select jsonb_agg(e - 'author' - 'cosmetics' - 'username' - 'user_id' - 'name' order by n)
        from jsonb_array_elements(settings->'quiz'->'winners') with ordinality x(e,n)), '[]'))
      else settings->'quiz' end)
$$;

create function private.shop_awards() returns setof jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', 'shop:' || o.tx_id, 'kind', case when o.gift_from is not null then 'gift' else 'shop' end,
    'title', i.title, 'item_kind', i.kind, 'found_at', o.bought_at,
    'author', private.shop_person(coalesce(o.gift_from, o.user_id)), 'recipient', private.shop_person(o.user_id))
  from public.shop_owned o join public.shop_items i on i.id = o.item_id
  where o.bought_at > now() - interval '1 day' and (o.gift_from is not null or o.price_paid >= 1000)
  union all
  select jsonb_build_object('id', 'shop:' || o.tx_id, 'kind', 'shop', 'title', i.title, 'item_kind', i.kind,
    'found_at', o.created_at, 'author', private.shop_person(o.user_id))
  from public.shop_orders o join public.shop_items i on i.id = o.item_id join public.wallet_transactions tx on tx.id = o.tx_id
  where o.created_at > now() - interval '1 day' and tx.amount <= -1000 and o.refund_tx_id is null
$$;

-- Extend the current definitions so the schedule, quiz, host bets, breaking news and
-- previously deployed adjustments continue to run through their original code paths.
do $$
declare
  d text := pg_get_functiondef('private.tv_broadcast_tick(timestamptz)'::regprocedure);
  a text := '  if not c.enabled or c.control in (''stopped'',''maintenance'') then';
  b text := '    if random() < ';
  c text := '      v := private.tv_show_frame(j, ss, t);';
  e text := '  if v is distinct from c.current then';
  f text := 'and h.source is distinct from ''quiz''';
begin
  if position(a in d) = 0 or position(b in d) = 0 or position(c in d) = 0 or position(e in d) = 0
    or position(f in d) = 0 then raise exception 'tv_broadcast_tick: shop integration points missing'; end if;
  d := replace(d, a, '  perform private.shop_expire(ss, t);' || chr(10) || a ||
    chr(10) || '    perform private.shop_tv_settings(ss, t, false, false);');
  d := replace(d, '  if c.control = ''paused'' then',
    '  if c.control = ''paused'' then' || chr(10) || '    perform private.shop_tv_settings(ss, t, false, false);');
  d := replace(d, b, '    j := private.shop_pick_joke(t);' || chr(10) ||
    '    if j.id is null and random() < ');
  d := replace(d, c, c || chr(10) || '      v := private.shop_joke_frame(v, j, t);');
  d := replace(d, f, f || ' and h.source is distinct from ''shop_shoutout''');
  d := replace(d, e, '
  if private.shop_office_online(t) and v->>''kind'' = ''dashboard'' and c.suspended is null and private.tv_show_window(ss, t)
    and (select coalesce(bool_or(expires_at > t), false) = false from public.shop_orders where item_id = ''svc-gag'' and status = ''airing'') then
    hb := private.shop_shoutout(ss, t);
    if hb is not null then
      perform private.tv_show_close(v, t, ''completed'');
      v := hb;
      insert into public.tv_broadcast_history(id, kind, source, started_at, duration_seconds, result)
      values ((v->>''id'')::uuid, ''news'', ''shop_shoutout'', t, 25, ''started'');
    end if;
  end if;
  s := s || private.shop_tv_settings(ss, t, v->>''kind'' = ''dashboard'', private.shop_office_online(t));
' || e);
  execute d;

  d := pg_get_functiondef('private.tv_show_frame(tv_show_jokes,tv_show_settings,timestamptz)'::regprocedure);
  a := 'declare extra public.tv_show_jokes;';
  b := 'where status = ''ready'' and id <> j.id';
  c := 'jid := private.tv_show_from_library();';
  if position(a in d) = 0 or position(b in d) = 0 or position(c in d) = 0 then
    raise exception 'tv_show_frame: shop integration points missing';
  end if;
  d := replace(d, a, a || '
    shop_theme text := case when private.tv_show_window(ss, t) and private.shop_office_online(t) then
      (select payload from public.shop_orders where item_id = ''svc-joke-topic'' and status = ''queued'' and created_at <= t
       order by created_at, id limit 1) end;');
  d := replace(d, b, b || ' and (shop_theme is distinct from j.program or program = shop_theme)');
  d := replace(d, c, 'jid := case when shop_theme = j.program then private.tv_show_from_library(shop_theme)
                                  else private.tv_show_from_library() end;');
  execute d;
end $$;

do $$
declare d text; needle text;
begin
  d := pg_get_functiondef('public.rpc_tv_broadcast_snapshot()'::regprocedure);
  needle := '  return jsonb_build_object(''server_time'', v->''server_time''';
  if position(needle in d) = 0 then raise exception 'Shop public snapshot integration point missing'; end if;
  d := replace(d, needle, '
  if f->''show'' ? ''shoutout'' then
    f := jsonb_set(f #- ''{show,shoutout}'' #- ''{show,shop_order}'', ''{show,parts}'', jsonb_build_array(''Привет звучит в офисном эфире.''));
    f := jsonb_set(f, ''{script,body}'', to_jsonb(''Привет звучит в офисном эфире.''::text));
  end if;
  if jsonb_typeof(f) = ''object'' then f := f #- ''{show,shop_credits}''; end if;
' || needle);
  execute replace(d, '''settings'', v->''settings''', '''settings'', private.shop_public_tv(v->''settings'')');

  d := pg_get_functiondef('private.tv_awards_feed()'::regprocedure);
  needle := 'select e.value as x from jsonb_array_elements(private.egg_feed()) e';
  if position(needle in d) = 0 then raise exception 'Shop awards feed integration point missing'; end if;
  d := replace(d, needle, needle || chr(10) || '    union all select * from private.shop_awards()');
  execute replace(d, '''name'', coalesce(nullif(trim(p.display_name), ''''), p.username::text)',
    '''name'', coalesce(nullif(trim(p.display_name), ''''), p.username::text), ''author'', private.shop_person(p.id)');

  d := pg_get_functiondef('private.egg_feed()'::regprocedure);
  needle := '''egg_id'',f.egg_id';
  if position(needle in d) = 0 then raise exception 'Shop egg feed integration point missing'; end if;
  execute replace(d, needle, needle || ', ''author'', private.shop_person(p.id)');

  d := pg_get_functiondef('private.tv_quiz_live(timestamptz)'::regprocedure);
  needle := '''place'', a.place, ''reward'', a.reward';
  if position(needle in d) = 0 then raise exception 'Shop quiz integration point missing'; end if;
  execute replace(d, needle, needle || ', ''author'', private.shop_person(p.id)');
  d := pg_get_functiondef('private.egg_board()'::regprocedure);
  needle := '''name'',';
  if position(needle in d) = 0 then raise exception 'Shop egg board integration point missing'; end if;
  execute replace(d, needle, '''author'', private.shop_person(id), ' || needle);
end $$;

revoke all on function private.shop_air_seconds(public.tv_show_settings,timestamptz,timestamptz),
  private.shop_expire(public.tv_show_settings,timestamptz), private.shop_office_online(timestamptz), private.shop_on_air(public.shop_orders),
  private.shop_shoutout(public.tv_show_settings,timestamptz),
  private.shop_tv_settings(public.tv_show_settings,timestamptz,boolean,boolean), private.tv_show_from_library(text),
  private.shop_pick_joke(timestamptz), private.shop_joke_frame(jsonb,public.tv_show_jokes,timestamptz),
  private.shop_public_tv(jsonb), private.shop_awards() from public, anon, authenticated;

insert into public.shop_items(id, kind, title, description, price, asset, sort, available_until, meta) values
  ('frame-paper', 'frame', 'Канцелярская', 'Лист в клетку, аккуратно прихваченный скрепкой.', 300, '/assets/shop/frame-paper.webp', 1, null, '{}'),
  ('frame-tape', 'frame', 'Изолента', 'Синяя изолента крест-накрест. Держится лучше временного решения.', 300, '/assets/shop/frame-tape.webp', 2, null, '{}'),
  ('frame-ledger', 'frame', 'Бухгалтерская книга', 'Зелёная разлиновка и печать «ПРОВЕДЕНО».', 500, '/assets/shop/frame-ledger.webp', 3, null, '{}'),
  ('frame-server', 'frame', 'Серверная стойка', 'Светодиоды по кругу. Зелёный значит почти всё в порядке.', 800, '/assets/shop/frame-server.webp', 4, null, '{}'),
  ('frame-index', 'frame', 'B-tree', 'Ветви индекса обнимают аватарку.', 800, '/assets/shop/frame-index.webp', 5, null, '{}'),
  ('frame-neon', 'frame', 'Неон казино', 'Две светящиеся трубки, розовая и бирюзовая.', 1000, '/assets/shop/frame-neon.webp', 6, null, '{}'),
  ('frame-roulette', 'frame', 'Колесо рулетки', 'Красные и чёрные сектора, зелёное зеро сверху.', 1200, '/assets/shop/frame-roulette.webp', 7, null, '{}'),
  ('frame-cards', 'frame', 'Веер карт', 'Четыре туза охраняют фотографию по углам.', 1200, '/assets/shop/frame-cards.webp', 8, null, '{}'),
  ('frame-laurel', 'frame', 'Лавры', 'Золотые ветви за выслугу лет в запросах.', 1500, '/assets/shop/frame-laurel.webp', 9, null, '{}'),
  ('frame-gold', 'frame', 'Золото конторы', 'Массивный обод с гравировкой LUZBET.', 3000, '/assets/shop/frame-gold.webp', 10, null, '{}'),
  ('frame-diamond', 'frame', 'Бриллиантовая', 'Огранка, холодные блики и зависть бухгалтерии.', 5000, '/assets/shop/frame-diamond.webp', 11, null, '{}'),
  ('frame-ny', 'frame', 'Новогодняя', 'Гирлянда и мандарины по краю.', 700, '/assets/shop/frame-ny.webp', 12, '2027-01-11T00:00:00+02:00', '{}'),
  ('badge-coffee', 'badge', 'Кофеман', 'Коллекционный значок рядом с именем.', 200, '/assets/shop/badge-coffee.webp', 13, null, '{}'),
  ('badge-duck', 'badge', 'Уточка-дебаггер', 'Коллекционный значок рядом с именем.', 300, '/assets/shop/badge-duck.webp', 14, null, '{}'),
  ('badge-dba', 'badge', 'DBA', 'Коллекционный значок рядом с именем.', 500, '/assets/shop/badge-dba.webp', 15, null, '{}'),
  ('badge-fire', 'badge', 'На полной', 'Коллекционный значок рядом с именем.', 500, '/assets/shop/badge-fire.webp', 16, null, '{}'),
  ('badge-receipt', 'badge', 'Должник', 'Коллекционный значок рядом с именем.', 300, '/assets/shop/badge-receipt.webp', 17, null, '{}'),
  ('badge-target', 'badge', 'Снайпер', 'Коллекционный значок рядом с именем.', 800, '/assets/shop/badge-target.webp', 18, null, '{}'),
  ('badge-shield', 'badge', 'Неуязвимый', 'Коллекционный значок рядом с именем.', 800, '/assets/shop/badge-shield.webp', 19, null, '{}'),
  ('badge-turtle', 'badge', 'Медленный запрос', 'Коллекционный значок рядом с именем.', 300, '/assets/shop/badge-turtle.webp', 20, null, '{}'),
  ('badge-bolt', 'badge', 'Индекс по всему', 'Коллекционный значок рядом с именем.', 700, '/assets/shop/badge-bolt.webp', 21, null, '{}'),
  ('badge-hat', 'badge', 'Аристократ', 'Коллекционный значок рядом с именем.', 1000, '/assets/shop/badge-hat.webp', 22, null, '{}'),
  ('badge-brain', 'badge', 'Эрудит', 'Коллекционный значок рядом с именем.', 700, '/assets/shop/badge-brain.webp', 23, null, '{}'),
  ('badge-clover', 'badge', 'Счастливчик', 'Коллекционный значок рядом с именем.', 1000, '/assets/shop/badge-clover.webp', 24, null, '{}'),
  ('badge-rocket', 'badge', 'Прод', 'Коллекционный значок рядом с именем.', 600, '/assets/shop/badge-rocket.webp', 25, null, '{}'),
  ('badge-sleep', 'badge', 'Ночной бэкап', 'Коллекционный значок рядом с именем.', 400, '/assets/shop/badge-sleep.webp', 26, null, '{}'),
  ('badge-tree', 'badge', 'Ёлка', 'Коллекционный значок рядом с именем.', 300, '/assets/shop/badge-tree.webp', 27, '2027-01-11T00:00:00+02:00', '{}'),
  ('badge-crown', 'badge', 'Корона', 'Коллекционный значок рядом с именем.', 1500, '/assets/shop/badge-crown.webp', 28, null, '{}'),
  ('title-debtor', 'title', 'Почётный должник', 'Титул под вашим именем.', 300, null, 29, null, '{}'),
  ('title-access', 'title', 'Лицо с допуском', 'Титул под вашим именем.', 400, null, 30, null, '{}'),
  ('title-backup', 'title', 'Хранитель бэкапов', 'Титул под вашим именем.', 600, null, 31, null, '{}'),
  ('title-indexes', 'title', 'Повелитель индексов', 'Титул под вашим именем.', 850, null, 32, null, '{}'),
  ('title-coffee', 'title', 'Главный по кофе', 'Титул под вашим именем.', 400, null, 33, null, '{}'),
  ('title-rollback', 'title', 'Заслуженный ROLLBACK', 'Титул под вашим именем.', 900, null, 34, null, '{}'),
  ('title-intern', 'title', 'Стажёр навсегда', 'Титул под вашим именем.', 300, null, 35, null, '{}'),
  ('title-dealer', 'title', 'Гроза дилера', 'Титул под вашим именем.', 750, null, 36, null, '{}'),
  ('title-martingale', 'title', 'Мастер мартингейла', 'Титул под вашим именем.', 700, null, 37, null, '{}'),
  ('title-1337', 'title', 'Тот самый с 1337', 'Титул под вашим именем.', 1337, null, 38, null, '{}'),
  ('title-friday', 'title', 'Пятничный деплой', 'Титул под вашим именем.', 600, null, 39, null, '{}'),
  ('title-replica', 'title', 'Человек-реплика', 'Титул под вашим именем.', 500, null, 40, null, '{}'),
  ('title-where', 'title', 'Без WHERE', 'Титул под вашим именем.', 800, null, 41, null, '{}'),
  ('title-complaints', 'title', 'Отдел жалоб', 'Титул под вашим именем.', 450, null, 42, null, '{}'),
  ('title-senior', 'title', 'Сеньор-лудоман', 'Титул под вашим именем.', 800, null, 43, null, '{}'),
  ('title-accountant', 'title', 'Друг главбуха', 'Титул под вашим именем.', 1100, null, 44, null, '{}'),
  ('title-roulette', 'title', 'Ветеран рулетки', 'Титул под вашим именем.', 1000, null, 45, null, '{}'),
  ('title-night', 'title', 'Ночной смотритель', 'Титул под вашим именем.', 650, null, 46, null, '{}'),
  ('title-quiz', 'title', 'Победитель викторин', 'Титул под вашим именем.', 1400, null, 47, null, '{}'),
  ('title-legend', 'title', 'Легенда конторы', 'Титул под вашим именем.', 2000, null, 48, null, '{}'),
  ('background-servers', 'background', 'Серверная', 'Ряды стоек и холодные синие огни.', 1000, '/assets/shop/background-servers.webp', 49, null, '{}'),
  ('background-felt', 'background', 'Казино-зал', 'Изумрудное сукно, стежки и золотая разметка стола.', 1200, '/assets/shop/background-felt.webp', 50, null, '{}'),
  ('background-archive', 'background', 'Архив', 'Высокие стеллажи с папками и тёплый свет ламп.', 1500, '/assets/shop/background-archive.webp', 51, null, '{}'),
  ('background-night', 'background', 'Ночной офис', 'Город за панорамными окнами.', 1700, '/assets/shop/background-night.webp', 52, null, '{}'),
  ('background-space', 'background', 'Космос мониторинга', 'Созвездия мониторинга и орбиты графиков.', 2400, '/assets/shop/background-space.webp', 53, null, '{}'),
  ('background-vault', 'background', 'Золотой сейф', 'Массивная дверь с золотым штурвалом.', 3000, '/assets/shop/background-vault.webp', 54, null, '{}'),
  ('svc-shoutout', 'service', 'Заказ в эфир', 'Привет коллеге в отдельном 25-секундном кадре.', 500, null, 55, null, '{"max_chars":140}'),
  ('svc-ticker', 'service', 'Своя строка', 'Строка в бегущей ленте на один эфирный час.', 200, null, 56, null, '{"max_chars":80}'),
  ('svc-gag', 'service', 'Гэг по заказу', 'Выберите гэг ведущего для ближайшей паузы.', 300, null, 57, null, '{"options":[{"id":"money-fan","label":"Веер"},{"id":"spinner","label":"Спиннер"},{"id":"cards-shuffle","label":"Тасует карты"},{"id":"dice-throw","label":"Бросает кости"},{"id":"chips-stack","label":"Башня фишек"},{"id":"coffee-sip","label":"Глоток кофе"},{"id":"watch-check","label":"Проверяет часы"},{"id":"calculator-tears","label":"Слёзы над калькулятором"},{"id":"tie-adjust","label":"Поправляет галстук"},{"id":"yawn","label":"Зевает"},{"id":"sunglasses-deal","label":"Очки дилера"},{"id":"rubber-duck","label":"Уточка"},{"id":"explain-scroll","label":"Длинный свиток"},{"id":"prod-helmet","label":"Каска для прода"},{"id":"party-popper-fail","label":"Хлопушка дала сбой"},{"id":"magic-coin","label":"Фокус с монетой"},{"id":"air-guitar","label":"Воздушная гитара"},{"id":"disco-point","label":"Диско"},{"id":"binoculars","label":"Бинокль"},{"id":"glasses-over","label":"Взгляд поверх очков"},{"id":"paper-plane","label":"Бумажный самолёт"},{"id":"juggle-mandarins","label":"Жонглирует мандаринами"}]}'),
  ('svc-studio', 'service', 'Студия по заказу', 'Выберите декорации для следующего выпуска анекдотов.', 800, null, 58, null, '{"options":[{"id":"news","label":"Новости"},{"id":"finance","label":"Финансы"},{"id":"laboratory","label":"Лаборатория"},{"id":"newspaper","label":"Редакция"},{"id":"evening","label":"Вечерняя студия"},{"id":"investigation","label":"Расследования"},{"id":"weather","label":"Погода"},{"id":"accounting","label":"Бухгалтерия"},{"id":"night","label":"Ночная студия"}]}'),
  ('svc-portrait', 'service', 'Сотрудник часа', 'Ваш портрет на дашборде ТВ на 10 минут.', 400, null, 59, null, '{}'),
  ('svc-joke-topic', 'service', 'Анекдот по заказу', 'Выберите тему следующего выпуска анекдотов.', 300, null, 60, null, '{"options":[{"id":"news","label":"Базы данных"},{"id":"science","label":"Наука и дежурства"},{"id":"investigation","label":"Расследования"},{"id":"shopping","label":"Объявления"},{"id":"evening","label":"Ночные истории"},{"id":"finance","label":"Финансы"}]}');

create function private.shop_recent_gifts(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(g order by g.bought_at desc), '[]') from (
    select o.tx_id, o.bought_at, i.title, p.display_name as sender
    from public.shop_owned o join public.shop_items i on i.id = o.item_id join public.profiles p on p.id = o.gift_from
    where o.user_id = p_user and o.bought_at > now() - interval '30 days' order by o.bought_at desc limit 30
  ) g
$$;
revoke all on function private.shop_recent_gifts(uuid) from public, anon, authenticated;

do $$
declare d text; needle text;
begin
  d := pg_get_functiondef('public.rpc_me()'::regprocedure);
  needle := '''role'', me.role';
  if position(needle in d) = 0 then raise exception 'Shop player profile integration point missing'; end if;
  execute replace(d, needle, needle || ', ''shopAllowed'', not private.shop_is_host(me.id),
    ''shopGifts'', private.shop_recent_gifts(me.id)');

  d := pg_get_functiondef('public.rpc_egg_hunt()'::regprocedure);
  needle := '''n'',count(*),''sum'',sum(f.reward)';
  if position(needle in d) = 0 then raise exception 'Shop egg leaders integration point missing'; end if;
  execute replace(d, needle, needle || ', ''id'', p.id, ''username'', p.username');

  d := pg_get_functiondef('private.tv_challenge_now(timestamptz)'::regprocedure);
  needle := '''winner'',';
  if position(needle in d) = 0 then raise exception 'Shop challenge integration point missing'; end if;
  execute replace(d, needle, '''winner_person'', private.shop_person(c.winner_id), ' || needle);

  d := pg_get_functiondef('public.rpc_tv_live()'::regprocedure);
  needle := '''challenge'', ch,';
  if position(needle in d) = 0 then raise exception 'Shop live quiz integration point missing'; end if;
  execute replace(d, needle, '''challenge'', ch, ''quiz_winners'', private.tv_quiz_live(t)->''winners'', ''shop_gifts'', private.shop_recent_gifts(me.id),');
end $$;
