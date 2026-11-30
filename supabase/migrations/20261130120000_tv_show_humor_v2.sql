-- LuzBet TV — юмор v2: три типа шуток (переделанный анекдот / нелепость отдела / про коллег по их согласию),
-- 5 вариантов + выбор редактора (edge function), оценки 👍/👎 как образцы, модель Claude Haiku 5.5, лимит $0.10/день.

alter table public.tv_show_jokes add column if not exists kind text not null default 'office'
  check (kind in ('anekdot','office','colleague','library'));
alter table public.tv_show_jokes add column if not exists rating smallint not null default 0 check (rating between -1 and 1);
alter table public.tv_show_jokes add column if not exists mention_ids uuid[] not null default '{}';
update public.tv_show_jokes set kind = 'library' where source = 'library';

-- Коллега доступен для шутки: включён владельцем, описаны черты, не был героем за последние 24 часа.
create or replace function private.tv_show_person_ok(node uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.tv_universe_employees e join public.tv_universe_nodes n on n.id = e.node_id
    where e.node_id = node and e.mentions_enabled and n.status = 'active' and length(trim(coalesce(n.body, ''))) >= 3)
  and not exists(select 1 from public.tv_show_jokes j where node = any(j.mention_ids) and j.status <> 'rejected' and j.created_at > now() - interval '24 hours')
$$;

create or replace function public.svc_tv_show_context() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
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
end $$;

-- Автопроверка: упоминать можно только выбранного коллегу (если он ещё доступен), остальное — как раньше.
-- p_log_cost: стоимость пишется в журнал один раз на генерацию, при переборе вариантов — 0.
create or replace function public.svc_tv_show_ingest(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare parts text[]; title text := trim(coalesce(p->>'show_title', '')); head text := trim(coalesce(p->>'headline', ''));
  prog text := coalesce(p->>'program', 'news'); err text; jid uuid; norm text; mentions uuid[]; person uuid;
  k text := coalesce(p->>'kind', 'office'); full_text text;
begin
  select coalesce(array_agg(trim(e) order by n), '{}') into parts
  from jsonb_array_elements_text(case when jsonb_typeof(p->'parts') = 'array' then p->'parts' else '[]' end) with ordinality as t(e, n)
  where length(trim(e)) > 0;
  if prog not in ('news','times','finance','science','weather','investigation','court','shopping','awards','sport','evening') then prog := 'news'; end if;
  if k not in ('anekdot','office','colleague') then k := 'office'; end if;
  person := case when p->>'person_id' ~ '^[0-9a-f-]{36}$' then (p->>'person_id')::uuid end;
  norm := private.tv_show_norm(array_to_string(parts, ' '));
  full_text := title || ' ' || head || ' ' || array_to_string(parts, ' ');
  mentions := private.tv_universe_detect_mentions(full_text);
  if length(title) < 2 or length(title) > 34 then err := 'Название шоу: 2–34 символа';
  elsif length(head) < 3 or length(head) > 65 then err := 'Заголовок: 3–65 символов';
  elsif cardinality(parts) < 1 or cardinality(parts) > 3 then err := 'Нужно 1–3 части';
  elsif exists(select 1 from unnest(parts) q where length(q) < 15 or length(q) > 170) then err := 'Каждая часть: 15–170 символов';
  elsif full_text ~ '[^[:space:]]{31}' then err := 'Слишком длинное слово';
  elsif private.tv_show_has_cat(full_text) then err := 'Про кошек пока не шутим';
  elsif cardinality(mentions) > 0 and not (person is not null and mentions <@ array[person] and private.tv_show_person_ok(person)) then err := 'Упомянут сотрудник без разрешения';
  elsif exists(select 1 from public.tv_show_jokes j where j.status <> 'rejected' and j.created_at > now() - interval '60 days'
               and (j.normalized = norm or private.tv_universe_similarity(j.normalized, norm) >= 0.6)) then err := 'Повтор уже показанной шутки';
  end if;
  if err is null then
    insert into public.tv_show_jokes(source, kind, show_title, program, headline, parts, normalized, model, cost, mention_ids)
    values ('ai', k, title, prog, head, parts, norm, left(p->>'model', 120), nullif(p->>'cost', '')::numeric,
            case when k = 'colleague' and person is not null then array[person] else '{}'::uuid[] end)
    returning id into jid;
  end if;
  insert into public.tv_show_log(ok, model, cost, error, joke_id)
  values (err is null, left(p->>'model', 120), coalesce(nullif(p->>'cost', '')::numeric, 0), err, jid);
  return case when err is null then jsonb_build_object('ok', true, 'id', jid) else jsonb_build_object('ok', false, 'error', err) end;
end $$;

-- Пульт: оценки, список ребят, черты и согласие.
create or replace function public.rpc_tv_show_v2(p_action text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.profiles; node uuid;
begin
  me := private.require_staff('admin');
  if p_action = 'rate' then
    update public.tv_show_jokes set rating = greatest(-1, least(1, coalesce((p->>'rating')::int, 0))) where id = (p->>'id')::uuid;
    if (p->>'rating')::int = -1 then update public.tv_show_jokes set status = 'rejected' where id = (p->>'id')::uuid and status = 'ready'; end if;
    return jsonb_build_object('ok', true);
  elsif p_action = 'people' then
    return (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'name', n.name, 'traits', coalesce(n.body, ''), 'enabled', e.mentions_enabled) order by n.name), '[]')
            from public.tv_universe_employees e join public.tv_universe_nodes n on n.id = e.node_id where n.status = 'active');
  elsif p_action = 'person_save' then
    node := (p->>'id')::uuid;
    if length(coalesce(p->>'traits', '')) > 300 then raise exception 'traits_too_long'; end if;
    update public.tv_universe_nodes set body = trim(coalesce(p->>'traits', '')) where id = node and kind = 'employee';
    update public.tv_universe_employees set mentions_enabled = coalesce((p->>'enabled')::boolean, false) where node_id = node;
    return jsonb_build_object('ok', true);
  end if;
  raise exception 'unknown_action';
end $$;

-- Статус пульта: шутки с типом и оценкой (включая отклонённые с оценкой 👎 не показываем).
create or replace function public.rpc_tv_show_jokes() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x order by x.created_at desc), '[]') from (
    select id, created_at, source, kind, show_title, headline, parts, status, aired_at, cost, rating from public.tv_show_jokes
    where status <> 'rejected' and (source = 'ai' or status = 'aired') order by created_at desc limit 20) x
$$;

revoke all on function public.rpc_tv_show_v2(text, jsonb) from public, anon;
grant execute on function public.rpc_tv_show_v2(text, jsonb) to authenticated;
revoke all on function public.rpc_tv_show_jokes() from public, anon, authenticated;
grant execute on function public.rpc_tv_show_jokes() to service_role;
revoke all on function private.tv_show_person_ok(uuid) from public, anon, authenticated;

-- Модель посмешнее и жёсткий потолок 10 центов в день.
update public.tv_show_settings set model = 'anthropic/claude-haiku-5.5', model_name = 'Anthropic: Claude Haiku 5.5',
  input_price = 0.1, output_price = 0.5, daily_budget = 0.10, version = version + 1, updated_at = now() where id;
