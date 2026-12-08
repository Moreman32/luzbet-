-- «Анекдот от нейросети»: игрок пишет тему, Edge-функция shop-ai-joke сочиняет анекдот,
-- и он сразу прерывает офисный эфир плашкой поверх любого кадра. Если нейросеть не ответила — полный возврат.
-- Товар создаётся выключенным; включается после выкладки фронта (update shop_items set enabled = true where id = 'svc-ai-joke').

alter table public.shop_orders add column if not exists ai_text text;
alter table public.shop_orders add column if not exists ai_status text
  check (ai_status in ('pending','generating','ready','failed'));
alter table public.shop_orders add column if not exists ai_claimed_at timestamptz;

insert into public.shop_items(id, kind, title, description, price, asset, sort, enabled, stock, meta) values
  ('svc-ai-joke', 'service', 'Анекдот от нейросети',
   'Напишите тему — нейросеть сочинит анекдот, и он сразу прервёт эфир с подписью «по заказу: Имя».',
   600, null, 1, false, null, '{"max_chars":120,"daily_limit":12}')
on conflict (id) do nothing;

create or replace function private.shop_ai_joke_init() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.item_id = 'svc-ai-joke' then new.ai_status := 'pending'; end if;
  return new;
end $$;
revoke all on function private.shop_ai_joke_init() from public, anon, authenticated;
create trigger shop_orders_ai_joke_init before insert on public.shop_orders
for each row execute function private.shop_ai_joke_init();

-- Игрок (через Edge-функцию со своим JWT) забирает свой заказ в генерацию.
create or replace function public.rpc_shop_ai_joke_claim(p_order uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.profiles := private.caller(); o public.shop_orders;
begin
  update public.shop_orders set ai_status = 'generating', ai_claimed_at = now()
  where id = p_order and user_id = me.id and item_id = 'svc-ai-joke' and status = 'queued'
    and (ai_status = 'pending' or (ai_status = 'generating' and ai_claimed_at < now() - interval '60 seconds'))
  returning * into o;
  if o.id is null then return private.err('shop_ai_claim'); end if;
  return jsonb_build_object('ok', true, 'topic', o.payload, 'author', private.shop_person(o.user_id)->>'name');
end $$;
revoke all on function public.rpc_shop_ai_joke_claim(uuid) from public, anon;
grant execute on function public.rpc_shop_ai_joke_claim(uuid) to authenticated;

-- Результат пишет только Edge-функция сервисным ключом. Пустой текст — возврат денег.
create or replace function public.svc_shop_ai_joke_done(p_order uuid, p_text text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o public.shop_orders; body text := nullif(btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g')), '');
begin
  select * into o from public.shop_orders where id = p_order and item_id = 'svc-ai-joke' for update;
  if o.id is null or o.status <> 'queued' or o.ai_status <> 'generating' then return private.err('shop_ai_state'); end if;
  if body is null then
    update public.shop_orders set ai_status = 'failed', status = 'refunded', removed_at = now(),
      refund_tx_id = private.shop_refund(o) where id = o.id;
    return jsonb_build_object('ok', true, 'refunded', true);
  end if;
  update public.shop_orders set ai_status = 'ready', ai_text = left(body, 600) where id = o.id;
  return jsonb_build_object('ok', true, 'refunded', false);
end $$;
revoke all on function public.svc_shop_ai_joke_done(uuid, text) from public, anon, authenticated;
grant execute on function public.svc_shop_ai_joke_done(uuid, text) to service_role;

-- Эфир: зависшие генерации возвращаем, готовый анекдот прерывает эфир сразу (офис, рабочее окно, ТВ на связи).
do $$
declare d text := pg_get_functiondef('private.shop_tv_settings(public.tv_show_settings,timestamptz,boolean,boolean)'::regprocedure);
  a text := '  update public.shop_orders set status = ''aired''
  where status = ''airing'' and (';
  b text := '  if not inside or not online then return ''{}''::jsonb; end if;';
  c text := '  return jsonb_build_object(''shop_sponsor'',';
begin
  if position(a in d) = 0 or position(b in d) = 0 or position(c in d) = 0 then
    raise exception 'shop_tv_settings: ai joke integration points missing';
  end if;
  d := replace(d, a, '  -- Нейросеть не ответила за 3 минуты: полный возврат.
  update public.shop_orders x set ai_status = ''failed'', status = ''refunded'', removed_at = t,
    refund_tx_id = private.shop_refund(x)
  where item_id = ''svc-ai-joke'' and status = ''queued'' and ai_status in (''pending'',''generating'')
    and created_at < t - interval ''3 minutes'';
' || a);
  d := replace(d, b, b || '

  -- Анекдот от нейросети: один за раз, длительность по длине текста.
  if not exists (select from public.shop_orders where item_id = ''svc-ai-joke'' and status = ''airing'') then
    update public.shop_orders set status = ''airing'', aired_at = t,
      duration_seconds = least(40, greatest(16, 9 + char_length(ai_text) / 13)),
      expires_at = t + make_interval(secs => least(40, greatest(16, 9 + char_length(ai_text) / 13)))
    where id = (select id from public.shop_orders where item_id = ''svc-ai-joke'' and status = ''queued''
      and ai_status = ''ready'' order by created_at, id limit 1);
  end if;');
  d := replace(d, c, '  return jsonb_build_object(''shop_ai_joke'', (select private.shop_on_air(x) || jsonb_build_object(''text'', x.ai_text)
      from public.shop_orders x where item_id = ''svc-ai-joke'' and status = ''airing'' order by aired_at limit 1),
    ''shop_sponsor'',');
  execute d;

  d := pg_get_functiondef('private.shop_public_tv(jsonb)'::regprocedure);
  a := '- ''shop_sponsor'')';
  if position(a in d) = 0 then raise exception 'shop_public_tv: integration point missing'; end if;
  execute replace(d, a, '- ''shop_sponsor'' - ''shop_ai_joke'')');
end $$;
