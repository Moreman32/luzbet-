-- LuzBet TV: короткая версия «Присаживайтесь оба» в резервной библиотеке (вариант владельца).
update public.tv_universe_nodes
   set data = jsonb_set(data, '{script,body}', to_jsonb('«Доктор, у меня раздвоение личности». — «Кто из вас настоящий?» — «Оба. У нас Master-Master».'::text)),
       updated_at = now()
 where slug = 'anekdot-mysql-009';
