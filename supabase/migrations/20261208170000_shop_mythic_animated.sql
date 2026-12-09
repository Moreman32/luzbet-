-- Мифическая полка: анимированные титулы, значки и рамки. Рисуются CSS (meta.anim), картинок не нужно.
insert into public.shop_items(id, kind, title, description, price, asset, sort, enabled, stock, meta) values
 ('title-anim-glitch',  'title', 'Ошибка 500',              'Титул глючит прямо в рейтинге. Как прод в пятницу.',                 3500, null, -1, true, 3, '{"anim":"glitch","stock_total":3}'),
 ('title-anim-matrix',  'title', 'Мастер-мастер',           'Зелёные символы бегут по титулу, как бинлоги по репликам.',         4500, null, -1, true, 3, '{"anim":"matrix","stock_total":3}'),
 ('title-anim-fire',    'title', 'Горячий шард',            'Титул горит. Нагрузку никто не снимал.',                            5500, null, -1, true, 2, '{"anim":"fire","stock_total":2}'),
 ('title-anim-rainbow', 'title', 'Король джекпота',         'Переливается всеми цветами выигрыша.',                              7000, null, -1, true, 2, '{"anim":"rainbow","stock_total":2}'),
 ('title-anim-cosmos',  'title', 'Владелец конторы',        'Звёздное небо и золото. Один на всю контору.',                     12000, null, -1, true, 1, '{"anim":"cosmos","stock_total":1}'),
 ('badge-anim-coin',    'badge', 'Крутящаяся монета',       'Монета вертится возле имени без остановки.',                        2500, null, -1, true, 4, '{"anim":"coin","stock_total":4}'),
 ('badge-anim-heart',   'badge', 'Живой мастер',            'Сердце сервера бьётся. Пока бьётся — реплики живы.',               3000, null, -1, true, 3, '{"anim":"heart","stock_total":3}'),
 ('badge-anim-alarm',   'badge', 'Алерт в Telegram',        'Мигает и трясётся, как PMM в три часа ночи.',                       3500, null, -1, true, 3, '{"anim":"alarm","stock_total":3}'),
 ('badge-anim-dice',    'badge', 'Бросок костей',           'Кости катятся без конца. Удача на подходе.',                        4000, null, -1, true, 2, '{"anim":"dice","stock_total":2}'),
 ('badge-anim-diamond', 'badge', 'Сияющий бриллиант',       'Бриллиант с бегущими бликами. Видно с другого конца офиса.',        6000, null, -1, true, 2, '{"anim":"diamond","stock_total":2}'),
 ('frame-anim-neon',    'frame', 'Неоновый пульс',          'Рамка дышит розовым и голубым неоном.',                             5000, null, -1, true, 3, '{"anim":"neon","stock_total":3}'),
 ('frame-anim-matrix',  'frame', 'Бегущий индекс',          'Зелёный штрих бесконечно обходит аватар, как full scan.',          6500, null, -1, true, 3, '{"anim":"matrix","stock_total":3}'),
 ('frame-anim-fire',    'frame', 'Горящий прод',            'Аватар в огненном кольце. Всё под контролем.',                      8000, null, -1, true, 2, '{"anim":"fire","stock_total":2}'),
 ('frame-anim-rainbow', 'frame', 'Джекпот-радуга',          'Вращающееся радужное кольцо.',                                     12000, null, -1, true, 2, '{"anim":"rainbow","stock_total":2}'),
 ('frame-anim-galaxy',  'frame', 'Чёрная дыра',             'Вокруг аватара закручивается галактика с золотыми искрами. Одна штука.', 25000, null, -1, true, 1, '{"anim":"galaxy","stock_total":1}')
on conflict (id) do nothing;

create or replace function private.shop_cosmetics(p_user uuid) returns jsonb
language sql stable security definer set search_path to '' as $function$
  select coalesce((select jsonb_object_agg(i.kind, jsonb_build_object('id', i.id, 'asset', i.asset, 'title', i.title, 'price', i.price,
      'anim', i.meta->>'anim',
      'tier', case when i.meta->>'anim' is not null then 'mythic'
                   when (i.meta->>'elite')::boolean is true then 'elite'
                   when i.price >= 2000 then 'legend'
                   when i.price >= 1000 then 'epic'
                   when i.price >= 600 then 'rare'
                   else 'common' end))
    from public.shop_equipped e join public.shop_items i on i.id in (e.frame,e.badge,e.title,e.background)
    where e.user_id = p_user), '{}')
$function$;
