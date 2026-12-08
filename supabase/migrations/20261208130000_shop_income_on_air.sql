-- Выручка ведущего в эфире: плашка на каждую покупку («+N ЛК ведущему» и реплика ведущего),
-- в статистике ведущего — выручка магазина за сегодня и за неделю (для бегущей строки).
create or replace function private.shop_awards() returns setof jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', 'shop:' || o.tx_id, 'kind', case when o.gift_from is not null then 'gift' else 'shop' end,
    'title', i.title, 'item_kind', i.kind, 'found_at', o.bought_at, 'reward', o.price_paid,
    'author', private.shop_person(coalesce(o.gift_from, o.user_id)), 'recipient', private.shop_person(o.user_id))
  from public.shop_owned o join public.shop_items i on i.id = o.item_id
  where o.bought_at > now() - interval '1 day'
  union all
  select jsonb_build_object('id', 'shop:' || o.tx_id, 'kind', 'shop', 'title', i.title, 'item_kind', i.kind,
    'found_at', o.created_at, 'reward', -tx.amount, 'author', private.shop_person(o.user_id))
  from public.shop_orders o join public.shop_items i on i.id = o.item_id join public.wallet_transactions tx on tx.id = o.tx_id
  where o.created_at > now() - interval '1 day' and o.refund_tx_id is null
$$;

do $$
declare d text := pg_get_functiondef('private.tv_host_stats()'::regprocedure);
  a text := '''streak'', streak * sign)';
begin
  if position(a in d) = 0 then raise exception 'tv_host_stats: integration point missing'; end if;
  execute replace(d, a, '''streak'', streak * sign,
    ''shop_today'', (select coalesce(sum(amount), 0) from public.wallet_transactions where user_id = st.user_id and created_at >= day0
      and (type = ''shop_income'' or idempotency_key like ''shop-income-back:%'')),
    ''shop_week'', (select coalesce(sum(amount), 0) from public.wallet_transactions where user_id = st.user_id and created_at >= week0
      and (type = ''shop_income'' or idempotency_key like ''shop-income-back:%'')))');
end $$;
