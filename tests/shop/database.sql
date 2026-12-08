-- Run after the enum migration has been committed, in a transaction containing
-- the shop migration. The runner must roll the entire test transaction back.
do $$
declare
  player uuid := gen_random_uuid();
  recipient uuid := gen_random_uuid();
  other uuid := gen_random_uuid();
  staff uuid := gen_random_uuid();
  disabled uuid := gen_random_uuid();
  host uuid := gen_random_uuid();
  a jsonb; b jsonb; s jsonb;
  hello uuid; hello2 uuid; ticker uuid; portrait uuid; portrait2 uuid; gag uuid;
  studio uuid; topic uuid;
  t timestamptz := '2026-12-08 10:17:00+02';
  old_balance bigint;
  ss public.tv_show_settings;
begin
  insert into auth.users(id) values (player),(recipient),(other),(staff),(disabled),(host);
  perform public.svc_create_profile(null, player, 'shop_tester', 'Покупатель', 'player', 20000, null, false);
  perform public.svc_create_profile(null, recipient, 'shop_gift', 'Получатель', 'player', 0, null, false);
  perform public.svc_create_profile(null, other, 'shop_other', 'Коллега', 'player', 25, null, false);
  perform public.svc_create_profile(null, staff, 'shop_admin', 'Проверяющий', 'admin', 0, null, false);
  perform public.svc_create_profile(null, disabled, 'shop_disabled', 'Отключённый', 'player', 0, null, false);
  perform public.svc_create_profile(null, host, 'shop_anchor', 'Ведущий', 'player', 0, null, false);
  update public.profiles set status='disabled' where id=disabled;
  update public.tv_host_state set user_id = host where id;
  perform set_config('request.jwt.claims', jsonb_build_object('sub',player,'aal','aal2')::text, true);
  assert jsonb_array_length(public.rpc_shop_catalog()->'items') = 60;
  a := public.rpc_shop_buy('frame-neon',null,null,'same-click');
  b := public.rpc_shop_buy('frame-neon',null,null,'same-click');
  assert a = b and (a->>'balance')::int = 19000, 'double click must be idempotent';
  assert (select count(*) from public.wallet_transactions where user_id=player and type='shop') = 1;
  assert public.rpc_shop_buy('frame-gold',null,null,'same-click')->>'error' = 'shop_key';
  assert public.rpc_shop_buy('frame-neon',null,null,'second-click')->>'error' = 'shop_owned';
  assert public.rpc_shop_equip('badge','frame-neon')->>'error' = 'shop_equip';
  assert public.rpc_shop_equip('frame','frame-gold')->>'error' = 'shop_equip';
  assert public.rpc_shop_equip('frame','frame-neon')->'equipped'->'frame'->>'id' = 'frame-neon';
  assert public.rpc_shop_equip('frame')->'equipped' = '{}'::jsonb;
  perform public.rpc_shop_equip('frame','frame-neon');
  assert public.rpc_shop_cosmetics(array[player])->player::text->'frame'->>'id' = 'frame-neon';
  assert public.rpc_shop_buy('badge-coffee',recipient,null,'buy-gift')->>'ok' = 'true';
  assert public.rpc_shop_buy('badge-coffee',recipient,null,'again-gift')->>'error' = 'shop_owned';
  assert (select balance from public.wallets where user_id=recipient) = 0;
  perform set_config('request.jwt.claims', jsonb_build_object('sub',recipient,'aal','aal2')::text, true);
  assert public.rpc_shop_catalog()->'gifts'->0->>'sender' = 'Покупатель';
  assert public.rpc_shop_equip('badge','badge-coffee')->>'ok' = 'true';
  perform set_config('request.jwt.claims', jsonb_build_object('sub',other)::text, true);
  assert public.rpc_shop_buy('frame-paper',null,null,'low-funds')->>'error' = 'insufficient_funds';
  assert not exists (select from public.wallet_transactions where user_id=other and type='shop');
  perform set_config('request.jwt.claims', jsonb_build_object('sub',host)::text, true);
  assert public.rpc_shop_catalog()->>'error' = 'shop_host';
  assert public.rpc_shop_buy('frame-paper',null,null,'host-cant-buy')->>'error' = 'shop_host';
  perform set_config('request.jwt.claims', jsonb_build_object('sub',disabled)::text, true);
  begin
    perform public.rpc_shop_buy('frame-paper',null,null,'disabled-cant-buy');
    raise exception 'disabled player purchase should fail';
  exception when invalid_authorization_specification then
    assert sqlerrm = 'account_disabled';
  end;
  assert not exists (select from public.wallet_transactions where user_id in (host,disabled) and type='shop');
  assert not has_table_privilege('authenticated','public.shop_orders','select');
  assert not has_table_privilege('anon','public.shop_items','select');
  assert not exists (select from pg_proc f where proname like 'rpc\_%shop%' and has_function_privilege('anon',f.oid,'execute'));

  perform set_config('request.jwt.claims', jsonb_build_object('sub',player,'aal','aal2')::text, true);
  assert public.rpc_shop_buy('svc-ticker',null,E'line\nbreak','bad-test')->>'error' = 'shop_text';
  assert public.rpc_shop_buy('svc-ticker',null,'ok' || chr(133),'bad-nel-test')->>'error' = 'shop_text';
  assert public.rpc_shop_buy('svc-ticker',null,repeat('🚀',81),'too-long')->>'error' = 'shop_text';
  assert public.rpc_shop_buy('svc-gag',null,'unknown-id','bad-gag!')->>'error' = 'shop_key';
  assert public.rpc_shop_buy('svc-gag',null,'unknown-id','bad-gag-choice')->>'error' = 'shop_option';
  hello := (public.rpc_shop_buy('svc-shoutout',recipient,'  <b>Привет!</b>  ','shoutout-1')->>'order')::uuid;
  hello2 := (public.rpc_shop_buy('svc-shoutout',recipient,'Привет!','shoutout-2')->>'order')::uuid;
  ticker := (public.rpc_shop_buy('svc-ticker',null,repeat('🚀',80),'ticker-test')->>'order')::uuid;
  portrait := (public.rpc_shop_buy('svc-portrait',null,null,'portrait-1')->>'order')::uuid;
  portrait2 := (public.rpc_shop_buy('svc-portrait',null,null,'portrait-2')->>'order')::uuid;
  gag := (public.rpc_shop_buy('svc-gag',null,'coffee-sip','gag-test')->>'order')::uuid;
  studio := (public.rpc_shop_buy('svc-studio',null,'night','studio-test')->>'order')::uuid;
  topic := (public.rpc_shop_buy('svc-joke-topic',null,'science','topic-test')->>'order')::uuid;
  assert hello is not null and ticker is not null and portrait is not null and topic is not null;

  update public.tv_show_settings set auto_show = false, breaking_enabled = false, starts = 9, ends = 17, weekdays = '{1,2,3,4,5}' where id;
  update public.tv_broadcast_channel set enabled = true, control = 'running', current = null, suspended = null, public_last_seen_at = t where id;
  insert into public.tv_broadcast_devices(name, created_by, token_hash, last_seen, expires_at) values ('Shop tester', staff, 'shop-test-token', t, t + interval '1 day');
  update public.shop_orders set created_at = t - interval '1 minute';
  update public.shop_orders set created_at = created_at - interval '1 second' where id in (hello, portrait);
  a := private.tv_broadcast_tick(t);
  assert a->'current'->'show'->'shoutout'->>'payload' = '<b>Привет!</b>', 'text is preserved literally';
  assert a->'current'->>'duration' = '25';
  assert a->'settings'->'ticker_custom'->0->>'id' = ticker::text;
  assert exists (select from jsonb_array_elements(a->'settings'->'egg_feed') e where e->>'kind' = 'gift');
  assert exists (select from jsonb_array_elements(a->'settings'->'egg_feed') e where e->>'kind' = 'shop');
  b := public.rpc_tv_broadcast_snapshot();
  assert b->'settings'->'ticker_custom' is null;
  assert b->'current'->'show'->'shoutout' is null;
  assert position('<b>Привет!</b>' in b::text) = 0;
  assert position('Покупатель' in b::text) = 0;
  -- Restore the fixture heartbeat after the public snapshot updates it with its own clock.
  update public.tv_broadcast_channel set public_last_seen_at = t + interval '26 seconds' where id;
  a := private.tv_broadcast_tick(t + interval '26 seconds');
  assert a->'current'->>'kind' = 'dashboard';
  assert a->'settings'->'shop_portrait'->>'id' = portrait::text;
  assert a->'settings'->'shop_gags'->0->>'id' = gag::text;
  assert (select status from public.shop_orders where id=hello) = 'aired';
  assert (select status from public.shop_orders where id=hello2) = 'queued';
  assert (select status from public.shop_orders where id=portrait2) = 'queued';

  perform set_config('request.jwt.claims', jsonb_build_object('sub',staff,'aal','aal2')::text, true);
  select balance into old_balance from public.wallets where user_id=player;
  assert public.rpc_admin_shop_remove(ticker, true)->>'status' = 'refunded';
  assert (select balance from public.wallets where user_id=player) = old_balance + 200;
  assert public.rpc_admin_shop_remove(ticker,true)->>'error' = 'shop_order_closed';
  assert public.rpc_admin_shop_remove(portrait)->>'status' = 'removed';
  assert (select refund_tx_id from public.shop_orders where id=portrait) is null;
  assert (select balance from public.wallets where user_id=player) = old_balance + 200;
  assert (public.rpc_admin_shop_items()->>'refunded')::int >= 200;
  assert public.rpc_admin_shop_item_save('frame-paper',100,false)->>'ok' = 'true';
  assert (select count(*) from public.admin_audit_log where actor_id=staff and action in ('shop_item_save','shop_remove')) = 3;

  -- Test the actual schedule across the overnight boundary, and reservation of a theme and studio.
  select * into ss from public.tv_show_settings where id;
  assert private.shop_air_seconds(ss,'2026-12-07 17:30:00+02','2026-12-08 10:30:00+02') = 7200;
  update public.shop_orders set created_at = '2026-12-07 17:30:00+02' where id=hello2;
  perform private.shop_expire(ss, '2026-12-08 10:29:59+02');
  assert (select status from public.shop_orders where id=hello2) = 'queued';
  perform private.shop_expire(ss, '2026-12-08 10:30:00+02');
  assert (select status from public.shop_orders where id=hello2) = 'expired';
  perform private.shop_expire(ss, '2026-12-08 10:30:01+02');
  assert (select count(*) from public.wallet_transactions where idempotency_key='shop-refund:'||hello2 and amount=500) = 1;
  insert into public.tv_show_jokes(source,show_title,program,headline,parts) values
    ('ai','Наука','science','Тестовая шутка','{Проверено}');
  assert (private.shop_pick_joke(t)).program = 'science';
  update public.tv_broadcast_channel set public_last_seen_at = t + interval '45 minutes' where id;
  update public.tv_broadcast_devices set last_seen = t + interval '45 minutes' where token_hash = 'shop-test-token';
  update public.tv_show_settings set force_at = t + interval '45 minutes' where id;
  s := private.tv_broadcast_tick(t + interval '45 minutes');
  assert s->'current'->'show'->>'program' = 'science';
  assert s->'current'->'show'->>'studio' = 'night';
  assert jsonb_array_length(s->'current'->'show'->'shop_credits') = 2;
  assert (select balance from public.wallets where user_id=player) =
    (select sum(amount) from public.wallet_transactions where user_id=player), 'wallet differs from ledger';
end $$;
