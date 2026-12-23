insert into public.achievements(id,sort,icon,title,description,reward,goal,hidden) values
 ('radar_start',720,'📡','Вышли на связь','Завершить раунд в «Радаре».',100,1,false),
 ('radar_width',721,'📶','Весь диапазон','Испытать все три ширины луча в «Радаре».',200,3,false),
 ('radar_single',722,'🎯','Тонкая настройка','Поймать сигнал лучом шириной в один сектор.',250,1,false),
 ('radar_trio',723,'🎛️','Чистый эфир','Поймать все три сигнала за раунд.',350,1,false),
 ('polar_start',724,'🚢','Отдать швартовы','Завершить рейс «Полярной почты».',100,1,false),
 ('polar_tow',725,'⚓','Плечом к плечу','Провести два корабля в сцепке.',200,1,false),
 ('polar_bank',726,'🏠','Тихая гавань','Забрать досрочную выплату после первого удара льда.',150,1,false),
 ('polar_cargo',727,'📦','В целости и сохранности','Доставить три посылки до конца рейса без досрочной выплаты.',300,1,false);
update public.achievements set goal=12,description='Сыграть во все 12 действующих игр казино.' where id='all_games';

alter function private.ach_state(uuid) rename to ach_state_before_north;
create function private.ach_state(p_user uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 with plays as (
  select game_slug, state, jsonb_array_length(coalesce(state->'pool','[]')) as linked
  from public.casino_rounds where user_id=p_user and status='finished' and game_slug in ('radar','polar')
 ), stats as (
  select jsonb_build_object(
   'radar_start',count(*) filter(where game_slug='radar'),
   'radar_width',count(distinct state#>>'{plan,1}') filter(where game_slug='radar'),
   'radar_single',count(*) filter(where game_slug='radar' and state#>>'{plan,1}'='1' and (state->>'hits')::int>0),
   'radar_trio',count(*) filter(where game_slug='radar' and state->>'hits'='3'),
   'polar_start',count(*) filter(where game_slug='polar'),
   'polar_tow',count(*) filter(where game_slug='polar' and linked=2),
   'polar_bank',count(*) filter(where game_slug='polar' and linked=4),
   'polar_cargo',count(*) filter(where game_slug='polar' and linked<>4 and state->>'hits'='3'),
   'all_games',(select count(*) from public.game_definitions g where g.status='enabled' and exists
     (select from public.casino_rounds r where r.user_id=p_user and r.status='finished' and r.game_slug=g.slug))
  ) as p from plays
 ), combined as materialized (select private.ach_state_before_north(p_user) st,p from stats)
 select jsonb_build_object('progress',(st->'progress')||p,'done',(st->'done')||
   (select jsonb_object_agg(id,(p->>id)::bigint>=goal) from public.achievements where p ? id)) from combined
$$;
revoke all on function private.ach_state(uuid),private.ach_state_before_north(uuid) from public,anon,authenticated,service_role;

insert into public.egg_catalog(id,title,kind,reward,sort,level,hint,section) values
 ('north_beacon','Одинокий маяк','egg',200,250,'easy','Север на циферблате. Луч освещает только самый верхний сектор.','site'),
 ('north_midnight','За полночь','egg',200,251,'easy','Начните с последнего сектора и захватите первый. Всего два.','site'),
 ('north_dawn','Восход','egg',200,252,'easy','Осветите четыре сектора, начиная строго с востока.','site'),
 ('north_south','Южный полюс','egg',200,253,'easy','Один сектор строго напротив первого.','site'),
 ('north_west','Западный ветер','egg',200,254,'easy','Поверните на запад и осветите два соседних сектора по часовой стрелке.','site'),
 ('north_bridge','Мост','egg',200,255,'easy','Отправьте посылки по порядку на крайний левый, средний и крайний правый корабли.','site'),
 ('north_echo','Обратный адрес','egg',200,256,'easy','Первая и третья едут на первом корабле. Средняя — на последнем.','site'),
 ('north_center','Центр тяжести','egg',200,257,'easy','Весь груз принимает корабль в самом центре.','site'),
 ('north_down','Обратный отсчёт','egg',200,258,'easy','Отсчитайте от трёх до одного. Это номера кораблей для трёх посылок по порядку.','site'),
 ('north_pier','Чётный причал','egg',200,259,'easy','Только чётные корабли. Начните со второго и чередуйте.','site');

create function private.north_secret(game text, plan jsonb) returns text
language sql immutable set search_path='' as $$
 select case game when 'radar' then case plan
   when '[0,1]' then 'north_beacon' when '[7,2]' then 'north_midnight' when '[2,4]' then 'north_dawn'
   when '[4,1]' then 'north_south' when '[6,2]' then 'north_west' end
 when 'polar' then case plan
   when '[0,2,4]' then 'north_bridge' when '[0,4,0]' then 'north_echo' when '[2,2,2]' then 'north_center'
   when '[2,1,0]' then 'north_down' when '[1,3,1]' then 'north_pier' end end
$$;
create function private.north_find() returns trigger language plpgsql security definer set search_path='' as $$
declare k text:=private.north_secret(new.game_slug,new.state->'plan');
begin
 if k is not null then perform private.egg_award(new.user_id,k,new.id); end if;
 return null;
end $$;
revoke all on function private.north_secret(text,jsonb),private.north_find() from public,anon,authenticated,service_role;
create trigger north_find after update of status on public.casino_rounds for each row
 when (new.game_slug in ('radar','polar') and new.status='finished' and old.status='active')
 execute function private.north_find();

-- First qualifying finished round per player and secret since launch.
do $$
declare rec record;
begin
 for rec in select distinct on (user_id,k) user_id,id,k from (
   select user_id,id,finished_at,private.north_secret(game_slug,state->'plan') k from public.casino_rounds
   where status='finished' and game_slug in ('radar','polar')
 ) q where k is not null order by user_id,k,finished_at,id loop
   perform private.egg_award(rec.user_id,rec.k,rec.id);
 end loop;
end $$;

insert into public.tv_challenge_templates(id,title,game_slug,min_mult,min_net,min_bet,reward) values
 ('radar_x3','Получить выплату от ×3 в «Радаре»','radar',3,null,20,300),
 ('radar_x7','Получить выплату от ×7 в «Радаре»','radar',7,null,20,500),
 ('polar_x15','Получить выплату от ×1,5 в «Полярной почте»','polar',1.5,null,20,300),
 ('polar_x3','Получить выплату от ×3 в «Полярной почте»','polar',3,null,20,500);
