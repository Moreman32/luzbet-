-- Все продажи магазина идут на счёт ведущего ТВ (tv_host_state.user_id).
-- Возврат заказа забирает деньги у ведущего обратно — сколько есть на балансе (в минус не уходит); игроку возвращается всегда полная сумма.
alter table public.wallet_transactions
  drop constraint wallet_tx_sign,
  add constraint wallet_tx_sign check (
    (type in ('bet', 'shop') and amount < 0) or
    (type in ('opening','payout','refund','bonus','cashback','jackpot','achievement','shop_income') and amount > 0) or
    type = 'admin_adjustment'
  );

do $$
declare d text := pg_get_functiondef('public.rpc_shop_buy(text,uuid,text,text)'::regprocedure);
  a text := '  tx := private.post_tx(me.id, -i.price, ''shop'', ledger_key, null, request || jsonb_build_object(''order'', order_id));';
begin
  if position(a in d) = 0 then raise exception 'rpc_shop_buy: integration point missing'; end if;
  d := replace(d, a, a || '
  -- Выручка — ведущему.
  if (select user_id from public.tv_host_state where id) is not null then
    perform private.post_tx((select user_id from public.tv_host_state where id), i.price, ''shop_income'', ''shop-income:'' || tx.id, null,
      jsonb_build_object(''kind'', ''shop_income'', ''item'', i.id, ''buyer'', me.id, ''order'', order_id, ''shop_tx'', tx.id));
  end if;');
  execute d;
end $$;

do $$
declare d text := pg_get_functiondef('private.shop_refund(public.shop_orders)'::regprocedure);
  a text := '    jsonb_build_object(''order'', o.id, ''item'', o.item_id));
  return tx.id;';
begin
  if position(a in d) = 0 then raise exception 'shop_refund: integration point missing'; end if;
  d := replace(d, 'declare tx public.wallet_transactions;', 'declare tx public.wallet_transactions; host uuid; inc public.wallet_transactions; take bigint;');
  d := replace(d, a, '    jsonb_build_object(''order'', o.id, ''item'', o.item_id));
  -- Забрать выручку у того ведущего, кому она пришла, — не больше его текущего баланса.
  select * into inc from public.wallet_transactions where idempotency_key = ''shop-income:'' || o.tx_id;
  if inc.id is not null then
    host := inc.user_id;
    select least(balance, inc.amount) into take from public.wallets where user_id = host for update;
    if take > 0 then
      perform private.post_tx(host, -take, ''shop'', ''shop-income-back:'' || o.id, null,
        jsonb_build_object(''kind'', ''shop_income_refund'', ''order'', o.id, ''item'', o.item_id));
    end if;
  end if;
  return tx.id;');
  execute d;
end $$;
