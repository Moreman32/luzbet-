-- Магазин: всё ограничено. Косметика — общий тираж на офис (stock), услуги — дневной лимит (meta.daily_limit),
-- плюс элитная полка: платиновая рамка, «Олигарх конторы», «Спонсор эфира» (7 дней), «Именной гэг» (30 дней, раз в день).

alter table public.shop_orders add column if not exists last_shown_at timestamptz;

-- Тиражи косметики (23 игрока): дешёвое ~10, среднее 4–7, дорогое 1–3. Уже проданное вычитается.
with plan(id, total) as (values
  ('frame-paper',10),('frame-tape',10),('frame-ledger',8),('frame-server',6),('frame-index',6),('frame-neon',5),
  ('frame-roulette',5),('frame-cards',5),('frame-laurel',4),('frame-gold',3),('frame-diamond',2),('frame-ny',8),
  ('badge-coffee',10),('badge-duck',10),('badge-dba',7),('badge-fire',7),('badge-receipt',10),('badge-target',5),
  ('badge-shield',5),('badge-turtle',10),('badge-bolt',5),('badge-hat',4),('badge-brain',5),('badge-clover',4),
  ('badge-rocket',7),('badge-sleep',7),('badge-tree',10),('badge-crown',2),
  ('title-debtor',5),('title-access',5),('title-coffee',5),('title-intern',5),('title-complaints',5),('title-replica',5),
  ('title-backup',4),('title-friday',4),('title-night',4),
  ('title-indexes',3),('title-rollback',3),('title-dealer',3),('title-martingale',3),('title-where',3),('title-senior',3),
  ('title-accountant',2),('title-roulette',2),('title-quiz',2),('title-1337',1),('title-legend',1),
  ('background-servers',5),('background-felt',5),('background-archive',4),('background-night',4),('background-space',3),('background-vault',2))
update public.shop_items i set
  stock = greatest(0, p.total - (select count(*) from public.shop_owned o where o.item_id = i.id)),
  meta = i.meta || jsonb_build_object('stock_total', p.total)
from plan p where p.id = i.id;

-- Дневные лимиты услуг (по Кипру, считаются все заказы дня, кроме возвращённых).
update public.shop_items set meta = meta || jsonb_build_object('daily_limit', case id
  when 'svc-shoutout' then 6 when 'svc-ticker' then 8 when 'svc-gag' then 10
  when 'svc-studio' then 3 when 'svc-portrait' then 6 when 'svc-joke-topic' then 4 end)
where id in ('svc-shoutout','svc-ticker','svc-gag','svc-studio','svc-portrait','svc-joke-topic');

-- Элитная полка.
insert into public.shop_items(id, kind, title, description, price, asset, sort, stock, meta) values
  ('frame-platinum', 'frame', 'Платиновая', 'Холодная платина с гравировкой LUZBET. Всего три на весь офис.', 15000,
   '/assets/shop/frame-platinum.webp', 0, 3, '{"stock_total":3,"elite":true}'),
  ('title-oligarch', 'title', 'Олигарх конторы', 'Единственный экземпляр. Кто купил первым — тот и олигарх.', 20000,
   null, 0, 1, '{"stock_total":1,"elite":true}'),
  ('svc-sponsor', 'service', 'Спонсор эфира', '«Эфир спонсирует: Имя» в бегущей строке и титрах всех выпусков 7 дней. Одновременно один спонсор, следующий — в очереди.', 10000,
   null, 0, null, '{"elite":true,"max_open":2,"days":7}'),
  ('svc-signature-gag', 'service', 'Именной гэг', 'Ведущий 30 дней показывает выбранный гэг раз в день с подписью «по заказу: Имя». Всего два места.', 25000,
   null, 0, 2, '{"stock_total":2,"elite":true,"days":30}')
on conflict (id) do update set title = excluded.title, description = excluded.description, price = excluded.price,
  asset = excluded.asset, sort = excluded.sort, meta = excluded.meta;
update public.shop_items e set meta = e.meta || jsonb_build_object('options', g.meta->'options')
from public.shop_items g where e.id = 'svc-signature-gag' and g.id = 'svc-gag';

-- Сколько заказов услуги сегодня (по Кипру), без возвращённых.
create or replace function private.shop_today_count(p_item text) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.shop_orders
  where item_id = p_item and status not in ('refunded','expired')
    and (created_at at time zone 'Asia/Nicosia')::date = (now() at time zone 'Asia/Nicosia')::date
$$;
revoke all on function private.shop_today_count(text) from public, anon, authenticated;

-- Покупка: проверка дневного лимита и очереди спонсоров до списания.
do $$
declare d text := pg_get_functiondef('public.rpc_shop_buy(text,uuid,text,text)'::regprocedure);
  a text := '    order_id := gen_random_uuid();';
begin
  if position(a in d) = 0 then raise exception 'rpc_shop_buy: integration point missing'; end if;
  if position('or i.stock = 0 or' in d) = 0 then raise exception 'rpc_shop_buy: stock check missing'; end if;
  d := replace(d, 'or i.stock = 0 or', 'or');
  d := replace(d, '  if p_target is not null and (p_target = me.id or not exists (', '  if i.stock = 0 then return private.err(''shop_sold_out''); end if;
  if p_target is not null and (p_target = me.id or not exists (');
  d := replace(d, a, '    if (i.meta ? ''daily_limit'') and private.shop_today_count(i.id) >= (i.meta->>''daily_limit'')::int then
      return private.err(''shop_sold_out_today'');
    end if;
    if (i.meta ? ''max_open'') and (select count(*) from public.shop_orders where item_id = i.id and status in (''queued'',''airing''))
       >= (i.meta->>''max_open'')::int then
      return private.err(''shop_sold_out'');
    end if;
' || a);
  execute d;
end $$;

-- Витрина: сколько осталось сегодня у услуг.
do $$
declare d text := pg_get_functiondef('public.rpc_shop_catalog()'::regprocedure);
  a text := '''owned'', o.user_id is not null, ''on_sale'',';
begin
  if position(a in d) = 0 then raise exception 'rpc_shop_catalog: integration point missing'; end if;
  d := replace(d, a, '''owned'', o.user_id is not null,
      ''left_today'', case when i.meta ? ''daily_limit'' then greatest(0, (i.meta->>''daily_limit'')::int - private.shop_today_count(i.id)) end,
      ''open_orders'', case when i.meta ? ''max_open'' then (select count(*) from public.shop_orders z where z.item_id = i.id and z.status in (''queued'',''airing'')) end,
      ''on_sale'',');
  execute d;
end $$;

-- Эфир: спонсор (7 дней) и именной гэг (раз в день, 30 дней).
do $$
declare d text := pg_get_functiondef('private.shop_tv_settings(public.tv_show_settings,timestamptz,boolean,boolean)'::regprocedure);
  a text := '  if not inside or not online then return ''{}''::jsonb; end if;';
  b text := '  return jsonb_build_object(''ticker_custom'',';
  c text := '    ''shop_gags'', case when dashboard then (select jsonb_agg(private.shop_on_air(x)) from public.shop_orders x
      where item_id = ''svc-gag'' and status = ''airing'') end,';
begin
  if position(a in d) = 0 or position(b in d) = 0 or position(c in d) = 0 then raise exception 'shop_tv_settings: integration points missing'; end if;
  d := replace(d, a, a || '

  -- Спонсор: один активный, следующий — по очереди; именной гэг — сразу на 30 дней.
  if not exists (select from public.shop_orders where item_id = ''svc-sponsor'' and status = ''airing'') then
    update public.shop_orders set status = ''airing'', aired_at = t, expires_at = t + interval ''7 days''
    where id = (select id from public.shop_orders where item_id = ''svc-sponsor'' and status = ''queued'' and created_at <= t
      order by created_at, id limit 1);
  end if;
  update public.shop_orders set status = ''airing'', aired_at = t, expires_at = t + interval ''30 days''
  where item_id = ''svc-signature-gag'' and status = ''queued'' and created_at <= t;
  if dashboard and not exists (select from public.shop_orders where item_id = ''svc-gag'' and status = ''airing'')
     and extract(hour from t at time zone ''Asia/Nicosia'') >= 11 then
    update public.shop_orders set last_shown_at = t
    where id = (select id from public.shop_orders where item_id = ''svc-signature-gag'' and status = ''airing''
      and (last_shown_at is null or (last_shown_at at time zone ''Asia/Nicosia'')::date < (t at time zone ''Asia/Nicosia'')::date)
      and not exists (select from public.shop_orders y where y.item_id = ''svc-signature-gag'' and y.last_shown_at > t - interval ''12 seconds'')
      order by last_shown_at nulls first, created_at limit 1);
  end if;');
  d := replace(d, c, '    ''shop_gags'', case when dashboard then (select jsonb_agg(g.x) from (
      select private.shop_on_air(x) x from public.shop_orders x where item_id = ''svc-gag'' and status = ''airing''
      union all
      select private.shop_on_air(x) || jsonb_build_object(''id'', x.id::text || '':'' || to_char(x.last_shown_at, ''YYYYMMDD''),
        ''started_at'', x.last_shown_at, ''expires_at'', x.last_shown_at + interval ''12 seconds'', ''signature'', true)
      from public.shop_orders x where item_id = ''svc-signature-gag'' and status = ''airing'' and x.last_shown_at > t - interval ''12 seconds'') g) end,');
  d := replace(d, b, '  return jsonb_build_object(''shop_sponsor'', (select private.shop_on_air(x) from public.shop_orders x
      where item_id = ''svc-sponsor'' and status = ''airing'' order by aired_at limit 1),
    ''ticker_custom'',');
  execute d;
end $$;

-- Публичная трансляция (вне офиса) — без имени спонсора, как и остальные заказы.
do $$
declare d text := pg_get_functiondef('private.shop_public_tv(jsonb)'::regprocedure);
  a text := '- ''shop_portrait'')';
begin
  if position(a in d) = 0 then raise exception 'shop_public_tv: integration point missing'; end if;
  execute replace(d, a, '- ''shop_portrait'' - ''shop_sponsor'')');
end $$;

-- Спонсор и именной гэг ждут в очереди дольше 2 эфирных часов — их не истекать и не возвращать.
do $$
declare d text := pg_get_functiondef('private.shop_expire(public.tv_show_settings,timestamptz)'::regprocedure);
  a text := 'where status = ''queued'' and created_at <= t - interval ''2 hours''';
begin
  if position(a in d) = 0 then raise exception 'shop_expire: integration point missing'; end if;
  execute replace(d, a, a || ' and item_id not in (''svc-sponsor'',''svc-signature-gag'')');
end $$;
