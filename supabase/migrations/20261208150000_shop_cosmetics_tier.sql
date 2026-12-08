-- Уровень редкости купленной косметики для оформления: обычный, редкий, эпический, легендарный, элита.
create or replace function private.shop_cosmetics(p_user uuid) returns jsonb
language sql stable security definer set search_path to '' as $function$
  select coalesce((select jsonb_object_agg(i.kind, jsonb_build_object('id', i.id, 'asset', i.asset, 'title', i.title,
      'tier', case when (i.meta->>'elite')::boolean is true then 'elite'
                   when i.price >= 2000 then 'legend'
                   when i.price >= 1000 then 'epic'
                   when i.price >= 600 then 'rare'
                   else 'common' end))
    from public.shop_equipped e join public.shop_items i on i.id in (e.frame,e.badge,e.title,e.background)
    where e.user_id = p_user), '{}')
$function$;
