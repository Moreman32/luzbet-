insert into public.egg_catalog(id,title,kind,reward,sort,level,hint,section) values
('vault_dial','Антиподкрутка','egg',200,221,'easy','В лобби нажмите на золотое обещание в заголовке. Верните регулятор на ноль.','site'),
('vault_pager','Пейджер из девяностых','egg',200,222,'easy','В лобби нажмите на приветствие над главным заголовком. Вам оставили сообщение.','site'),
('vault_stamp','Лицензия на обед','egg',200,223,'easy','В Конторе проверьте наклонную печать отдела сатиры.','site'),
('vault_legal','Юридическая матрёшка','egg',200,224,'medium','В Конторе нажмите на строчку про лицензию над заголовком.','site'),
('vault_podium','Фотофиниш','egg',200,225,'easy','В Рейтинге потрогайте наклейку с надписью LIVE.','site'),
('vault_badge','Агент под прикрытием','egg',200,226,'medium','В Профиле нажмите на свой логин с собачкой в шапке.','site'),
('vault_tape','Перемотка','egg',200,227,'easy','В Истории найдите наклейку о том, что нельзя удалить. Нажмите на неё.','site'),
('vault_mirror','Зеркальный аудит','egg',200,228,'medium','В разделе Честность нажмите на английскую надпись над заголовком.','site'),
('vault_nest','Яйцо внутри яйца','egg',200,229,'medium','В Пасхалках нажмите на строку «Охота за секретами конторы».','site'),
('vault_signal','Пиратская частота','egg',200,230,'medium','В Пасхалках нажмите на надпись «Ваш прогресс». Поймайте сигнал из студии.','site');

-- The same short-lived visit ticket as the other site discoveries.
create function public.rpc_site_vault(p_ticket uuid,p_lock text,p_answer text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me public.profiles; loc text; solution text; id text;
begin
 me:=private.caller();
 if not private.awards_eligible(me.id) then return private.err('not_eligible'); end if;
 perform 1 from public.wallets where user_id=me.id for update;
 select v.route into loc from private.egg_visits v where v.user_id=me.id and v.id=p_ticket and v.expires_at>clock_timestamp() for update;
 if loc is null then return private.err('invalid_visit'); end if;
 select x.answer into solution from (values
 ('lobby','dial','LLR'),('lobby','pager','43556'),('office','stamp','312'),
 ('office','legal','231'),('rating','podium','231'),('profile','badge','3214'),
 ('history','tape','213'),('fairness','mirror','7604'),('eggs','nest','3142'),('eggs','signal','...---...')
 ) x(route,lock_id,answer) where x.route=loc and x.lock_id=p_lock;
 if solution is null then return private.err('invalid_route'); end if;
 if solution is distinct from p_answer then return jsonb_build_object('ok',true,'solved',false); end if;
 id:='vault_'||p_lock;
 return private.egg_award(me.id,id)||jsonb_build_object('id',id,'solved',true);
end $$;
revoke all on function public.rpc_site_vault(uuid,text,text) from public,anon,service_role;
grant execute on function public.rpc_site_vault(uuid,text,text) to authenticated;
notify pgrst,'reload schema';
