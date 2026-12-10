-- Анекдот от нейросети держится на офисном ТВ 5 минут (было 16–40 секунд по длине текста).
do $$
declare d text := pg_get_functiondef('private.shop_tv_settings(public.tv_show_settings,timestamptz,boolean,boolean)'::regprocedure);
  a text := 'least(40, greatest(16, 9 + char_length(ai_text) / 13))';
begin
  if (length(d) - length(replace(d, a, ''))) / length(a) <> 2 then
    raise exception 'shop_tv_settings: ai joke duration expression not found twice';
  end if;
  execute replace(d, a, '300');
end $$;
