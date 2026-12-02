-- Откат 20261202140000_tv_classic_mysql_only: прежний выбор типа шутки и прежняя резервная библиотека.
CREATE OR REPLACE FUNCTION public.svc_tv_show_context()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare person jsonb; k text; x float := random();
begin
  select jsonb_build_object('id', n.id, 'name', n.name, 'aliases', to_jsonb(n.aliases), 'traits', n.body) into person
  from public.tv_universe_employees e join public.tv_universe_nodes n on n.id = e.node_id
  where private.tv_show_person_ok(n.id) order by random() limit 1;
  k := case when person is not null and x < 0.25 then 'colleague' when x < (case when person is null then 0.55 else 0.70 end) then 'anekdot' else 'office' end;
  return jsonb_build_object(
    'settings', (select to_jsonb(s) - 'tv_password_hash' from public.tv_show_settings s where id),
    'kind', k,
    'person', case when k = 'colleague' then person end,
    'topic', (select jsonb_build_object('name', name, 'body', body) from public.tv_universe_nodes
              where kind = 'lore' and data->>'editorial_kind' = 'topic' and status = 'active'
                and not private.tv_show_has_cat(name || ' ' || coalesce(body, '')) order by random() limit 1),
    'liked', (select coalesce(jsonb_agg(jsonb_build_object('headline', headline, 'parts', parts)), '[]') from
              (select headline, parts from public.tv_show_jokes where rating = 1 order by random() limit 8) x),
    'disliked', (select coalesce(jsonb_agg(headline), '[]') from (select headline from public.tv_show_jokes where rating = -1 order by created_at desc limit 8) x),
    'recent', (select coalesce(jsonb_agg(headline), '[]') from (select headline from public.tv_show_jokes where source = 'ai' order by created_at desc limit 30) x),
    'stock', (select count(*) from public.tv_show_jokes where status = 'ready' and source = 'ai'),
    'spent_today', (select coalesce(sum(cost), 0) from public.tv_show_log where at >= date_trunc('day', now() at time zone 'Asia/Nicosia') at time zone 'Asia/Nicosia'));
end $function$;

update public.tv_universe_nodes set status = 'archived', updated_at = now() where slug like 'anekdot-mysql-%';
update public.tv_universe_nodes set status = 'active', updated_at = now()
 where kind = 'lore' and data->>'editorial_kind' = 'fallback' and slug like 'anekdot-classic-%';
