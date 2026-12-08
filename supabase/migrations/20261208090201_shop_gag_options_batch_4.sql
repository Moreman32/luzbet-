-- «Гэг по заказу»: семь готовых несезонных гэгов партии 4.
-- Дописываем отсутствующие id; сохраняем прежний порядок, подписи и остальную meta.
with requested as (
  select value as option, ord
  from jsonb_array_elements('[
    {"id":"server-hug","label":"Обнимает сервер"},
    {"id":"selfie","label":"Селфи ведущего"},
    {"id":"replica-mirror","label":"Зеркало с задержкой"},
    {"id":"receipt-long","label":"Бесконечный чек"},
    {"id":"champion-belt","label":"Чемпионский пояс"},
    {"id":"sticky-notes","label":"Стикеры на лице"},
    {"id":"envelope-open","label":"Интрига в конверте"}
  ]'::jsonb) with ordinality as options(value, ord)
)
update public.shop_items as item
set meta = jsonb_set(coalesce(item.meta, '{}'::jsonb), '{options}',
  coalesce(item.meta->'options', '[]'::jsonb) || (
    select coalesce(jsonb_agg(option order by ord), '[]'::jsonb)
    from requested
    where not coalesce(item.meta->'options', '[]'::jsonb)
      @> jsonb_build_array(jsonb_build_object('id', option->>'id'))
  ))
where item.id = 'svc-gag';
