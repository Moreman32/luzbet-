-- Night Shift. Only signed-in discoveries reveal fragments.
insert into public.egg_catalog(id,title,kind,reward,sort,level,hint,section) values
('night_power','Погасить этаж','egg',300,231,'hard','Лобби. Ищите выключатель в строке «Столы и аппараты».','site'),
('night_fax','Последний факс','egg',300,232,'hard','Лобби. Нажмите на номер служебной записки внизу страницы.','site'),
('night_safe','Сейф свидетеля','egg',300,233,'hard','Контора. Нажмите на заголовок «Контора».','site'),
('night_tower','Архив на колёсах','egg',300,234,'hard','История. Нажмите на «Архив вещественных доказательств».','site'),
('night_horse','Конь вне конкурса','egg',300,235,'hard','Рейтинг. Ищите ход в строке про отдел сравнительного унижения.','site'),
('night_clock','Часы без стрелок','egg',300,236,'hard','Профиль. Нажмите на наклейку о добровольной явке в личном деле.','site'),
('night_grid','Шифр ревизора','egg',300,237,'hard','Честность. Проверьте заголовок о том, почему касса не может подкрутить исход.','site'),
('night_bits','Чёрный ящик','egg',300,238,'hard','Профиль. Нажмите «Личное дело подозреваемого».','site'),
('night_maze','План эвакуации','egg',300,239,'hard','Контора → Правила. Нажмите на строку юридического отдела над заголовком.','site'),
('night_train','Последний лифт','egg',300,240,'hard','История. Нажмите на сам заголовок «История».','site'),
('night_air','Нулевая студия','egg',1000,241,'final','Соберите десять фрагментов ночной смены. Прочитайте их от заката до рассвета, начиная с 20:00.','site');

create function public.rpc_night_shift(p_ticket uuid,p_lock text,p_answer text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare me public.profiles; loc text; solution text; notes jsonb; letter text;
begin
 me:=private.caller();
 if not private.awards_eligible(me.id) then return private.err('not_eligible'); end if;
 if p_answer is null or octet_length(p_answer)>100 then return private.err('invalid_input'); end if;
 perform 1 from public.wallets where user_id=me.id for update;
 select v.route into loc from private.egg_visits v where v.user_id=me.id and v.id=p_ticket and v.expires_at>clock_timestamp() for update;
 if loc is null then return private.err('invalid_visit'); end if;
 if p_lock in ('notes','air') and loc='eggs' then
   select coalesce(jsonb_object_agg(f.egg_id,substr('ТАЙНЫЙЭФИР',x.pos::int,1)),'{}'::jsonb) into notes
   from unnest(array['horse','train','power','bits','grid','safe','maze','tower','fax','clock']) with ordinality x(k,pos)
   join public.egg_finds f on f.user_id=me.id and f.egg_id='night_'||x.k;
   if p_lock='notes' then return jsonb_build_object('ok',true,'notes',notes); end if;
   if (select count(*) from jsonb_object_keys(notes))<>10 then return jsonb_build_object('ok',true,'locked',true); end if;
   solution:='ТАЙНЫЙЭФИР';
 else
   select x.answer, x.part into solution,letter from (values
    ('lobby','power','110101001','Й'),
    ('lobby','fax','0111010001101011000101110','И'),
    ('office','safe','5072','Й'),
    ('history','tower','13123213212313','Ф'),
    ('rating','horse','18349276','Т'),
    ('profile','clock','0240','Р'),
    ('fairness','grid','СЛЕД','Ы'),
    ('profile','bits','7316','Н'),
    ('office','maze','RDDRURDD','Э'),
    ('history','train','4231','А')
   ) x(page,k,answer,part) where x.page=loc and x.k=p_lock;
 end if;
 if solution is null then return private.err('invalid_route'); end if;
 if solution<>p_answer then return jsonb_build_object('ok',true,'solved',false); end if;
 return private.egg_award(me.id,'night_'||p_lock)||jsonb_build_object('solved',true,'letter',letter);
end $$;
revoke all on function public.rpc_night_shift(uuid,text,text) from public,anon,service_role;
grant execute on function public.rpc_night_shift(uuid,text,text) to authenticated;
notify pgrst,'reload schema';
