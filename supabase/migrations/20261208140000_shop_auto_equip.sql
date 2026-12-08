-- Купленная или подаренная косметика сразу надевается, если этот слот пустой.
-- Уже надетое не трогаем: новая покупка не сбивает выбранный игроком вариант.
create or replace function private.shop_auto_equip() returns trigger
language plpgsql security definer set search_path = '' as $$
declare k text;
begin
  select i.kind::text into k from public.shop_items i where i.id = new.item_id;
  if k is null or k not in ('frame','badge','title','background') then return null; end if;
  if private.shop_is_host(new.user_id) then return null; end if;
  insert into public.shop_equipped(user_id) values (new.user_id) on conflict do nothing;
  update public.shop_equipped set
    frame = case when k = 'frame' and frame is null then new.item_id else frame end,
    badge = case when k = 'badge' and badge is null then new.item_id else badge end,
    title = case when k = 'title' and title is null then new.item_id else title end,
    background = case when k = 'background' and background is null then new.item_id else background end
  where user_id = new.user_id;
  return null;
end $$;

revoke all on function private.shop_auto_equip() from public, anon, authenticated;

create trigger shop_owned_auto_equip after insert on public.shop_owned
for each row execute function private.shop_auto_equip();

-- Уже купленное, но не надетое: надеваем самую свежую покупку в пустой слот.
insert into public.shop_equipped(user_id)
select distinct o.user_id from public.shop_owned o
join public.shop_items i on i.id = o.item_id
where i.kind::text in ('frame','badge','title','background') and not private.shop_is_host(o.user_id)
on conflict do nothing;

update public.shop_equipped e set
  frame = coalesce(e.frame, (select o.item_id from public.shop_owned o join public.shop_items i on i.id = o.item_id
    where o.user_id = e.user_id and i.kind::text = 'frame' order by o.bought_at desc limit 1)),
  badge = coalesce(e.badge, (select o.item_id from public.shop_owned o join public.shop_items i on i.id = o.item_id
    where o.user_id = e.user_id and i.kind::text = 'badge' order by o.bought_at desc limit 1)),
  title = coalesce(e.title, (select o.item_id from public.shop_owned o join public.shop_items i on i.id = o.item_id
    where o.user_id = e.user_id and i.kind::text = 'title' order by o.bought_at desc limit 1)),
  background = coalesce(e.background, (select o.item_id from public.shop_owned o join public.shop_items i on i.id = o.item_id
    where o.user_id = e.user_id and i.kind::text = 'background' order by o.bought_at desc limit 1))
where not private.shop_is_host(e.user_id);
