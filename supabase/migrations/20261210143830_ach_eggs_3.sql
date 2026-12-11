-- Achievements and discoveries observe immutable results; no game/RNG/payment functions change.
-- CLI migration new was attempted but the installed binary exits 137; timestamp generated in UTC.
create or replace function private.awards_eligible(u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.profiles where id=u and status::text='active') and not private.shop_is_host(u)
$$;
revoke all on function private.awards_eligible(uuid) from public,anon,authenticated,service_role;
alter table public.achievements add column if not exists hidden boolean not null default false;
insert into public.achievements(id,sort,icon,title,description,reward,goal,hidden) values
 ('mines_10',260,'💣','Сапёр высшей категории','Открыть 10 безопасных клеток в Mines и забрать.',600,null,false),
 ('hl_10',270,'🃏','Колода у меня в голове','Угадать 10 карт Hi-Lo подряд и забрать.',800,null,false),
 ('crash_x50',280,'🛰','Выход на орбиту','Забрать в Crash на ×50 и выше.',1000,null,false),
 ('crash_paper',290,'🧻','Бумажные руки','10 раз забрать в Crash на ×1.01–×1.10.',200,10,false),
 ('dice_safe_fail',300,'🫠','Невезучий статистик','Проиграть в Dice с шансом 95%.',300,null,false),
 ('dice_2',310,'🎯','Один из пятидесяти','Выиграть в Dice с шансом 2%.',1000,null,false),
 ('plinko_both',320,'↔️','От края до края','Попасть в обе крайние лунки Plinko.',500,2,false),
 ('roulette_three',330,'🚦','Светофор','Выиграть спины на красном, чёрном и зеро.',500,3,false),
 ('roulette_17',340,'7️⃣','Число семнадцать','Три выигрыша прямой ставкой на 17.',700,3,false),
 ('bj_five',350,'🖐','Пять карт и ни одного перебора','Выиграть рукой из 5 или более карт.',600,null,false),
 ('bj_three',360,'♠️','Натуральный хет-трик','Три натуральных блэкджека за день по Никосии.',900,null,false),
 ('slots_x100',370,'🧾','Чек на сотку','Получить в слотах выплату не менее ×100 ставки.',1000,null,false),
 ('horse_all',380,'🐎','Конюх','Выиграть на каждой из 8 лошадей.',800,8,false),
 ('horse_double',390,'🥈','Страховщик','Поставить на 4 лошадей в одном забеге и выйти в плюс.',300,null,false),
 ('streak_win_5',400,'📈','Полоса везения','5 раундов подряд с выплатой выше ставки.',500,5,false),
 ('streak_loss_10',410,'📉','Полоса для квартального отчёта','10 раундов подряд с нулевой выплатой.',300,10,false),
 ('comeback',420,'🔄','Камбэк','После раунда иметь меньше 100 ЛК, а позже в тот же день — хотя бы 5 000 ЛК.',1000,null,false),
 ('marathon',430,'🏃','Марафон','100 раундов за день по Никосии.',400,100,false),
 ('conveyor',440,'⚙️','Конвейер','25 раундов одной игры подряд с одинаковой ставкой за 5 минут.',300,25,false),
 ('early_bird',450,'🐓','Жаворонок','Раунд с 06:00 до 08:00 по Никосии.',100,null,false),
 ('lunch',460,'🍲','Обеденный перерыв','30 раундов с 13:00 до 14:00 за день по Никосии.',300,30,false),
 ('weekend',470,'📅','Без выходных','Раунды в субботу и воскресенье одной недели.',200,2,false),
 ('days_30',480,'🗓','Ветеран конторы','Играть в 30 разных днях.',1000,30,false),
 ('wagered_100k',490,'🏦','Оборот как у банка','Суммарные ставки не менее 100 000 ЛК.',1500,100000,false),
 ('balance_50k',500,'💼','Олигарх без титула','Иметь на балансе 50 000 ЛК.',2000,null,false),
 ('shop_first',510,'🛒','Первая закупка','Любая покупка в магазине.',100,null,false),
 ('shop_set',520,'🎨','Полный комплект','Владеть рамкой, значком, титулом и фоном.',500,4,false),
 ('shop_mythic',530,'✨','Миф во плоти','Купить вещь мифической полки.',1000,null,false),
 ('gift_3',540,'🎁','Щедрая душа','Подарить коллегам 3 вещи.',400,3,false),
 ('ai_joke',550,'🤖','Заказчик юмора','Заказанный анекдот от нейросети вышел в эфир.',200,null,false),
 ('ai_joke_5',560,'🎙','Сценарист','5 заказанных анекдотов от нейросети в эфире.',600,5,false),
 ('quiz_3',570,'🧠','Эрудит эфира','Стать победителем викторины 3 раза.',600,3,false),
 ('challenge_3',580,'🏁','Человек-челлендж','Выиграть челлендж часа 3 раза.',800,3,false),
 ('eggs_10',590,'🔍','Археолог-любитель','Найти 10 пасхалок.',500,10,false),
 ('ach_40',600,'🗂','Личное дело толще папки','Получить 40 других ачивок.',2000,40,false),
 ('zero_balance',610,'🕳','Обнулился','Баланс после раунда ровно 0.',777,null,true),
 ('bet_666',620,'😈','Ставка дьявола','Выиграть со ставкой ровно 666 ЛК.',666,null,true),
 ('bet_1_x10',630,'🪙','Скупердяй','10 раундов подряд со ставкой 1 ЛК.',300,null,true),
 ('loss_1337',640,'💀','Элитный проигрыш','Проиграть ставку ровно 1 337 ЛК.',1337,null,true),
 ('ny_last',650,'🎆','Последний раунд года','Раунд 31 декабря с 23:00 до полуночи по Никосии.',2026,null,true) on conflict(id) do nothing;
do $patch$
declare d text := pg_get_functiondef('private.ach_state(uuid)'::regprocedure);
begin
 if position('FUNCTION private.ach_state(' in d)=0 then raise exception 'ach_state integration missing'; end if;
 execute replace(d,'FUNCTION private.ach_state(','FUNCTION private.ach_state_before_3(');
end $patch$;
revoke all on function private.ach_state_before_3(uuid) from public,anon,authenticated,service_role;
create or replace function private.ach_state(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
 with r as materialized (
  select id,game_slug,bet_total,payout,state,finished_at,
   finished_at at time zone 'Europe/Nicosia' lt,
   row_number() over(order by finished_at,id) rn
  from public.casino_rounds where user_id=p_user and status::text='finished'
 ), a as (
  select coalesce(max((game_slug='mines' and state->>'phase'='CASHED' and jsonb_array_length(coalesce(state->'revealed','[]'))>=10)::int),0) mines_10,
   coalesce(max((game_slug='higher_lower' and state->>'phase'='CASHED' and (state->>'wins')::int>=10)::int),0) hl_10,
   coalesce(max((game_slug='crash' and state->>'phase'='CASHED' and (state->>'cashout')::numeric>=50)::int),0) crash_x50,
   count(*) filter(where game_slug='crash' and state->>'phase'='CASHED' and (state->>'cashout')::numeric between 1.01 and 1.10) crash_paper,
   coalesce(max((game_slug='dice' and not (state->>'won')::boolean and (state->>'chance')::numeric=95)::int),0) dice_safe_fail,
   coalesce(max((game_slug='dice' and (state->>'won')::boolean and (state->>'chance')::numeric=2)::int),0) dice_2,
   count(distinct state->>'bucket') filter(where game_slug='plinko' and (state->>'bucket')::int in (0,12)) plinko_both,
   count(distinct case when (state->>'number')::int=0 then 'zero'
     when (state->>'number')::int=any(array[1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]) then 'red' else 'black' end)
     filter(where game_slug='roulette' and payout>bet_total) roulette_three,
   count(*) filter(where game_slug='roulette' and exists(select from jsonb_array_elements(state->'lines') l where l->>'t'='straight' and l->'n'='[17]'::jsonb and (l->>'win')::numeric>0)) roulette_17,
   coalesce(max((game_slug='blackjack' and exists(select from jsonb_array_elements(state->'hands') h where h->>'result'='win' and jsonb_array_length(h->'cards')>=5))::int),0) bj_five,
   coalesce(max((game_slug='businka_slots' and payout>=100*bet_total)::int),0) slots_x100,
   coalesce(max((game_slug='horse' and payout>bet_total and jsonb_array_length(state->'lines')>=4)::int),0) horse_double,
   coalesce(max((lt::time>=time '06:00' and lt::time<time '08:00')::int),0) early_bird,
   count(distinct lt::date) days_30, coalesce(sum(bet_total),0) wagered_100k,
   coalesce(max((bet_total=666 and payout>bet_total)::int),0) bet_666,
   coalesce(max((bet_total=1337 and payout=0)::int),0) loss_1337,
   coalesce(max((extract(month from lt)=12 and extract(day from lt)=31 and extract(hour from lt)=23)::int),0) ny_last
  from r
 ), daily as (
  select count(*) n,count(*) filter(where lt::time>=time '13:00' and lt::time<time '14:00') lunch,
   count(*) filter(where game_slug='blackjack' and exists(select from jsonb_array_elements(state->'hands') h where h->>'result'='blackjack')) bj
  from r group by lt::date
 ), sequences as (
  select *,sum((payout<=bet_total)::int) over(order by rn) wg,
   sum((payout<>0)::int) over(order by rn) lg,
   sum((bet_total<>1)::int) over(order by rn) og,
   rn-row_number() over(partition by game_slug,bet_total order by rn) cg
  from r
 ), runs as (
  select coalesce(max(n),0) win from (select count(*) n from sequences where payout>bet_total group by wg) x
 ), losses as (
  select coalesce(max(n),0) loss from (select count(*) n from sequences where payout=0 group by lg) x
 ), ones as (
  select coalesce(max(n),0) n from (select count(*) n from sequences where bet_total=1 group by og) x
 ), conveyor as (
  select coalesce(max(n),0) n from (
   select count(*) over(partition by game_slug,bet_total,cg order by finished_at range between interval '5 minutes' preceding and current row) n from sequences
  ) x
 ), rb as materialized (
  -- Only the final stake/payout entry of a round is its post-round balance.
  -- Bonus/egg/challenge entries on the same round must not masquerade as settlement.
  select r.id,r.finished_at,r.lt,t.id tx_id,t.balance_after
  from r join lateral(select id,balance_after from public.wallet_transactions t
    where t.user_id=p_user and t.round_id=r.id and t.type::text in ('bet','payout') order by id desc limit 1) t on true
 ), extra as (
  select jsonb_build_object(
   'bj_three',case when coalesce((select max(bj) from daily),0)>=3 then 1 else 0 end,
   'horse_all',(select count(distinct l->>'h') from r cross join lateral jsonb_array_elements(state->'lines') l where game_slug='horse' and (l->>'win')::numeric>0),
   'marathon',coalesce((select max(n) from daily),0),'lunch',coalesce((select max(lunch) from daily),0),
   'streak_win_5',runs.win,'streak_loss_10',losses.loss,'bet_1_x10',ones.n,'conveyor',conveyor.n,
   'weekend',coalesce((select max(n) from(select count(distinct extract(isodow from lt)) n from r where extract(isodow from lt) in (6,7) group by date_trunc('week',lt)) x),0),
   'comeback',case when exists(select from rb x join rb y on y.tx_id>x.tx_id and y.lt::date=x.lt::date where x.balance_after<100 and y.balance_after>=5000) then 1 else 0 end,
   'zero_balance',case when exists(select from rb where balance_after=0) then 1 else 0 end,
   'balance_50k',case when greatest(coalesce((select max(balance_after) from public.wallet_transactions where user_id=p_user),0),coalesce((select balance from public.wallets where user_id=p_user),0))>=50000 then 1 else 0 end,
   'shop_first',case when exists(select from public.shop_owned where coalesce(gift_from,user_id)=p_user)
     or exists(select from public.shop_orders where user_id=p_user and status<>'refunded') then 1 else 0 end,
   'shop_set',(select count(distinct i.kind) from public.shop_owned o join public.shop_items i on i.id=o.item_id where o.user_id=p_user and i.kind in ('frame','badge','title','background')),
   'shop_mythic',case when exists(select from public.shop_owned o join public.shop_items i on i.id=o.item_id where coalesce(o.gift_from,o.user_id)=p_user and i.meta ? 'anim') then 1 else 0 end,
   'gift_3',(select count(*) from public.shop_owned where gift_from=p_user and user_id<>p_user),
   'ai_joke',least(1,(select count(*) from public.shop_orders where user_id=p_user and item_id='svc-ai-joke' and status='aired')),
   'ai_joke_5',(select count(*) from public.shop_orders where user_id=p_user and item_id='svc-ai-joke' and status='aired'),
   'quiz_3',(select count(distinct a.quiz_id) from public.tv_quiz_answers a join public.tv_quizzes q on q.id=a.quiz_id where a.user_id=p_user and a.place is not null and a.reward>0 and q.settled_at is not null),
   'challenge_3',(select count(*) from public.tv_challenges where winner_id=p_user and won_at is not null),
   'eggs_10',(select count(*) from public.egg_finds where user_id=p_user),
   'ach_40',(select count(*) from public.user_achievements where user_id=p_user and achievement_id<>'ach_40')
  )||to_jsonb(a) p from a,runs,losses,ones,conveyor
 ), old as(select private.ach_state_before_3(p_user) st)
 select jsonb_build_object('progress',(old.st->'progress')||extra.p,
  'done',(old.st->'done')||coalesce((select jsonb_object_agg(c.id,coalesce((extra.p->>c.id)::numeric,0)>=coalesce(c.goal,1))
    from public.achievements c where extra.p ? c.id),'{}'::jsonb)) from old,extra
$$;

create or replace function private.ach_list(p_user uuid, st jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
 with eligible as materialized(select id from public.profiles where private.awards_eligible(id)),
 counts as(select achievement_id,count(*) n from public.user_achievements join eligible on eligible.id=user_id group by achievement_id),
 population as(select count(*) n from eligible)
 select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'hidden',a.hidden,
  'icon',case when a.hidden and u.user_id is null then '🔒' else a.icon end,
  'title',case when a.hidden and u.user_id is null then '???' else a.title end,
  'description',case when a.hidden and u.user_id is null then 'Секретная ачивка. Отдел кадров не комментирует.' else a.description end,
  'reward',a.reward,'goal',case when not a.hidden or u.user_id is not null then a.goal end,
  'progress',case when not a.hidden or u.user_id is not null then st->'progress'->a.id end,
  'earnedAt',u.earned_at,'owners',coalesce(c.n,0),'players',population.n) order by a.sort),'[]'::jsonb)
 from public.achievements a cross join population left join public.user_achievements u on u.achievement_id=a.id and u.user_id=p_user
 left join counts c on c.achievement_id=a.id
$$;

create or replace function public.rpc_achievements_check() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.profiles; st jsonb; a public.achievements; fresh jsonb := '[]'; pass int;
begin
 me:=private.caller();
 if not private.awards_eligible(me.id) then return private.err('not_eligible'); end if;
 perform 1 from public.wallets where user_id=me.id for update;
 for pass in 1..2 loop
  st:=private.ach_state(me.id);
  for a in select x.* from public.achievements x where
    (x.id='ach_40')=(pass=2) and coalesce((st->'done'->>x.id)::boolean,false)
    and not exists(select from public.user_achievements u where u.user_id=me.id and u.achievement_id=x.id) order by x.sort loop
   insert into public.user_achievements(user_id,achievement_id,reward) values(me.id,a.id,a.reward) on conflict do nothing;
   if found then
    perform private.post_tx(me.id,a.reward,'achievement','ach:'||a.id||':'||me.id,null,jsonb_build_object('kind','achievement','id',a.id));
    fresh:=fresh||jsonb_build_array(jsonb_build_object('id',a.id,'icon',a.icon,'title',a.title,'reward',a.reward,'hidden',a.hidden));
   end if;
  end loop;
 end loop;
 st:=private.ach_state(me.id);
 return jsonb_build_object('ok',true,'new',fresh,'balance',(select balance from public.wallets where user_id=me.id),
  'earned',(select count(*) from public.user_achievements where user_id=me.id),'total',(select count(*) from public.achievements),'list',private.ach_list(me.id,st),
  'roundEggs',(select coalesce(jsonb_agg(x),'[]') from (select f.egg_id id,c.title,f.found_at,f.reward from public.egg_finds f join public.egg_catalog c on c.id=f.egg_id
    where f.user_id=me.id and f.round_id is not null and f.found_at>now()-interval '2 minutes' order by f.found_at desc limit 10) x));
end $$;

do $patch$
declare d text:=pg_get_functiondef('public.rpc_achievements_top()'::regprocedure); needle text:='count(u.achievement_id) n,';
begin
 if position(needle in d)=0 or position('p.status::text = ''active''' in d)=0 then raise exception 'ach top integration missing'; end if;
 d:=replace(d,needle,needle||' (select count(*) from public.user_achievements s join public.achievements c on c.id=s.achievement_id where s.user_id=p.id and c.hidden) secrets,');
 execute replace(d,'p.status::text = ''active''','private.awards_eligible(p.id)');
end $patch$;

-- Preserve existing egg/shop/quiz/challenge feed; append achievements and exclude ineligible winners.
do $patch$
declare d text:=pg_get_functiondef('private.tv_awards_feed()'::regprocedure);
 needle text:='select e.value as x from jsonb_array_elements(private.egg_feed()) e';
begin
 if position(needle in d)=0 then raise exception 'awards feed integration missing'; end if;
 d:=replace(d,needle,needle||$fragment$
 union all
 select jsonb_build_object('id','ach:'||u.user_id||':'||a.id,'kind','achievement','name',p.display_name,
 'title',a.title,'reward',u.reward,'found_at',u.earned_at)
 from public.user_achievements u join public.achievements a on a.id=u.achievement_id join public.profiles p on p.id=u.user_id
 where private.awards_eligible(p.id) and (a.reward>=1000 or a.hidden) and u.earned_at>now()-interval '3 days'
 $fragment$);
 if position('where a.place is not null' in d)=0 or position('where c.won_at >' in d)=0 then raise exception 'winner feed integration missing'; end if;
 d:=replace(d,'where a.place is not null','where private.awards_eligible(p.id) and a.place is not null');
 execute replace(d,'where c.won_at >','where private.awards_eligible(p.id) and c.won_at >');
end $patch$;
alter table public.egg_catalog add column if not exists hint text;
alter table public.egg_catalog add column if not exists section text;
insert into public.egg_catalog(id,title,kind,reward,sort,level,hint,section) values
('rollback','Откатчик','egg',500,100,'easy','Транзакция просит вернуть всё как было. Попробуйте поговорить с ней без поля ввода.','site'),
('explain','Оптимизатор','egg',500,101,'easy','Попросите план у пустой страницы на языке запросов.','site'),
('mysql_console','Человек с консолью','egg',1000,102,'medium','Под волной на клавиатуре прячется приглашение. Спросите у него о своих полномочиях.','site'),
('balance_triple','Курс не котируется','egg',500,103,'easy','Бухгалтерия отвечает на третий стук по кассе.','site'),
('garland','Электрик','egg',1000,104,'medium','Проверьте каждую лампу над входом: электрик должен обойти весь контур.','site'),
('snow_toggle','Метеоролог','egg',500,105,'easy','Частые перемены погоды за короткий срок заинтересуют отдел кадров.','site'),
('countdown','Нетерпеливый','egg',500,106,'easy','Семь обращений к праздничному дедлайну не ускорят время.','site'),
('idle_10','Сотрудник на месте','egg',1000,107,'medium','Побудьте в приёмной десять минут. Без движений, при открытом окне.','site'),
('host_room','Посторонним вход воспрещён','egg',500,108,'easy','У хозяина эфира должен быть собственный кабинет. Найдите его адрес.','site'),
('eggs_title','Пасхалка в пасхалке','egg',500,109,'easy','У архива есть заголовок. Проверено: он выдерживает три стука.','site'),
('dice_42','Ответ на главный вопрос','egg',1000,110,'medium','Вселенная помнит свой ответ. Настройте вероятность и задумайтесь перед броском.','site'),
('history_ctrl_z','Отменяльщик','egg',1000,111,'medium','В архиве прошлых ставок пять попыток отмены превращаются в приказ.','site'),
('rare_crash_two','Ровно двойка','rare',1000,112,'medium','Иногда ракета останавливается на первой круглой паре.','rare'),
('rare_dice_edge','Край шкалы','rare',1000,113,'medium','Статистика оставляет две самые дальние точки шкалы.','rare'),
('rare_roulette_repeat','Дежавю','rare',1500,114,'hard','Колесо трижды подряд повторяет одному сотруднику один номер.','rare'),
('rare_slots_line','Пять в ряд','rare',1000,115,'medium','Одна строка отчёта может состоять из пяти одинаковых записей.','rare'),
('rare_hl_aces','Три туза','rare',1500,116,'hard','Трое старших сотрудников колоды расписались в одном протоколе.','rare'),
('tv_code','Внимательный зритель','egg',1500,117,'hard','Рабочий эфир на полминуты открывает инвентарную карточку. Перепишите номер до закрытия дня.','tv'),
('archeologist_half','Полевой сезон','egg',2000,199,'final','Половина полевых карточек заполнена — пора сдавать промежуточный отчёт.','meta') on conflict(id) do nothing;
update public.egg_catalog set hint='Заполните все остальные карточки каталога, включая полевой отчёт.',section='meta' where id='archeologist';
update public.egg_catalog set section='tv' where id='tv_word';
create or replace function private.egg_award(p_user uuid,p_egg text,p_round uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.egg_catalog; n int; base_n int; base_total int; meta jsonb;
begin
 if not private.awards_eligible(p_user) then return jsonb_build_object('ok',false,'error','not_eligible'); end if;
 -- Lock BEFORE counting the collection; concurrent last finds cannot miss a meta award.
 perform 1 from public.wallets where user_id=p_user for update;
 select * into c from public.egg_catalog where id=p_egg;
 if c.id is null then return jsonb_build_object('ok',false,'error','unknown_egg'); end if;
 select count(*) into base_total from public.egg_catalog where id not in ('archeologist','archeologist_half');
 select count(*) into base_n from public.egg_finds f join public.egg_catalog cat on cat.id=f.egg_id
  where user_id=p_user and cat.id not in ('archeologist','archeologist_half');
 if (p_egg='archeologist_half' and base_n<ceil((select count(*) from public.egg_catalog)/2.0)) or
   (p_egg='archeologist' and exists(select from public.egg_catalog cat where cat.id<>'archeologist' and not exists(select from public.egg_finds f where f.user_id=p_user and f.egg_id=cat.id))) then
  return jsonb_build_object('ok',false,'error','incomplete_collection');
 end if;
 insert into public.egg_finds(user_id,egg_id,reward,round_id) values(p_user,p_egg,c.reward,p_round) on conflict do nothing;
 if not found then return jsonb_build_object('ok',true,'fresh',false,'reward',0); end if;
 perform private.post_tx(p_user,c.reward,'bonus','egg:'||p_user||':'||p_egg,p_round,jsonb_build_object('kind','egg','egg',p_egg));
 if p_egg not in ('archeologist','archeologist_half') then
  select count(*) into base_n from public.egg_finds where user_id=p_user and egg_id not in ('archeologist','archeologist_half');
  if base_n>=ceil((select count(*) from public.egg_catalog)/2.0) then perform private.egg_award(p_user,'archeologist_half'); end if;
  if base_n=base_total then meta:=private.egg_award(p_user,'archeologist'); end if;
 end if;
 select count(*) into n from public.egg_finds where user_id=p_user;
 return jsonb_build_object('ok',true,'fresh',true,'title',c.title,'reward',c.reward,'found',n,
  'total',(select count(*) from public.egg_catalog),'balance',(select balance from public.wallets where user_id=p_user),
  'final_awarded',coalesce((meta->>'fresh')::boolean,false));
end $$;

-- Browser facts are observations, not proof of physical input. The server owns every
-- counter, route ticket, duration and solution; the client never supplies timestamps.
create table private.egg_visits(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references public.profiles(id),
 route text not null,started_at timestamptz not null default clock_timestamp(),
 idle_since timestamptz not null default clock_timestamp(),data jsonb not null default '{}',
 expires_at timestamptz not null default clock_timestamp()+interval '2 hours'
);
create unique index egg_visits_user on private.egg_visits(user_id);
alter table private.egg_visits enable row level security;
revoke all on private.egg_visits from public,anon,authenticated,service_role;
create or replace function public.rpc_egg_extra(p_event text,p_data jsonb default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.profiles; v private.egg_visits; t timestamptz:=clock_timestamp(); k text; msg text; n int; ids jsonb;
begin
 me:=private.caller();
 if not private.awards_eligible(me.id) then return private.err('not_eligible'); end if;
 perform 1 from public.wallets where user_id=me.id for update;
 if octet_length(p_data::text)>4096 then return private.err('invalid_input'); end if;
 if p_event='visit' then
  if coalesce(p_data->>'route','') not in ('lobby','line','rating','history','fairness','office','profile','roulette','blackjack','slots','crash','dice','mines','higher_lower','plinko','horse','eggs','shop','host','missing','admin') then return private.err('invalid_route'); end if;
  insert into private.egg_visits(user_id,route) values(me.id,p_data->>'route') on conflict(user_id) do update
   set id=gen_random_uuid(),route=excluded.route,started_at=t,idle_since=t,data='{}',expires_at=t+interval '2 hours' returning * into v;
  return jsonb_build_object('ok',true,'ticket',v.id);
 end if;
 select * into v from private.egg_visits where user_id=me.id and id::text=p_data->>'ticket' and expires_at>t for update;
 if v.id is null then return private.err('invalid_visit'); end if;
 if p_event='activity' then update private.egg_visits set idle_since=t where id=v.id; return jsonb_build_object('ok',true); end if;
 if p_event='typing' then
  if right(lower(p_data->>'text'),8)='rollback' then k:='rollback';msg:='ROLLBACK выполнен. Ставки не откатываются.';
  elsif right(lower(p_data->>'text'),7)='explain' then k:='explain';msg:='type: ALL · rows: все ваши надежды · Extra: Using temporary совесть';
  end if;
 elsif p_event='console' and p_data->>'text'='SHOW GRANTS;' then k:='mysql_console';msg:='GRANT ожидание ON контора.* TO сотрудник;';
 elsif p_event='balance' then
  n:=case when (v.data->>'balance_at')::timestamptz>t-interval '1500 milliseconds' then coalesce((v.data->>'balance')::int,0)+1 else 1 end;
  update private.egg_visits set data=data||jsonb_build_object('balance',n,'balance_at',t) where id=v.id;
  if n>=3 then k:='balance_triple';msg:='Курс ЛК к рублю: не котируется. К мандаринам: 1:1'; end if;
 elsif p_event='garland' then
  n:=(p_data->>'total')::int; ids:=p_data->'indices';
  if n in (14,30) and jsonb_typeof(ids)='array' and jsonb_array_length(ids)=n and
   (select count(distinct value) from jsonb_array_elements_text(ids) where value ~ '^[0-9]+$' and value::int>=0 and value::int<n)=n then k:='garland'; end if;
 elsif p_event='snow' then
  n:=case when (v.data->>'snow_at')::timestamptz>t-interval '20 seconds' then coalesce((v.data->>'snow')::int,0)+1 else 1 end;
  update private.egg_visits set data=data||jsonb_build_object('snow',n,'snow_at',case when n=1 then t else (v.data->>'snow_at')::timestamptz end) where id=v.id;
  if n>=10 then k:='snow_toggle'; end if;
 elsif p_event in ('countdown','eggs_title','history_ctrl_z') then
  if (p_event='countdown' and v.route<>'lobby') or (p_event='eggs_title' and v.route<>'eggs') or (p_event='history_ctrl_z' and v.route<>'history') then return private.err('invalid_route'); end if;
  n:=coalesce((v.data->>p_event)::int,0)+1;
  update private.egg_visits set data=jsonb_set(data,array[p_event],to_jsonb(n)) where id=v.id;
  if n>=(case p_event when 'countdown' then 7 when 'eggs_title' then 3 else 5 end) then
   k:=p_event; if k='history_ctrl_z' then msg:='Отмена ставки невозможна. Приказ № 404.'; end if;
  end if;
 elsif p_event='idle' and v.route='lobby' and t-v.idle_since>=interval '600 seconds' then k:='idle_10';
 elsif p_event='host' and v.route='host' then k:='host_room';
 elsif p_event='dice_hover' and v.route='dice' and p_data->>'chance'='42' then
  if (v.data->>'hover_at') is null then
   update private.egg_visits set data=jsonb_set(data,'{hover_at}',to_jsonb(t)) where id=v.id;
   return jsonb_build_object('ok',true,'started',true);
  elsif t-(v.data->>'hover_at')::timestamptz>=interval '3 seconds' then k:='dice_42'; end if;
 elsif p_event='dice_leave' then update private.egg_visits set data=data-'hover_at' where id=v.id;
 end if;
 if k is null then return private.err('not_earned'); end if;
 return private.egg_award(me.id,k)||jsonb_build_object('message',msg,'id',k);
end $$;
revoke all on function public.rpc_egg_extra(text,jsonb) from public,anon,service_role;
grant execute on function public.rpc_egg_extra(text,jsonb) to authenticated;

-- The old endpoint remains an explicit allowlist; new IDs cannot bypass evidence.
-- Observe completed results only. Slot hits store [line,symbol,count,units].
create or replace function private.egg_observe(r public.casino_rounds) returns void
language plpgsql security definer set search_path = '' as $$
declare k text;
begin
 if r.status::text<>'finished' or not private.awards_eligible(r.user_id) then return; end if;
 if r.game_slug='crash' and (r.state->>'crash')::numeric=2 then k:='rare_crash_two';
 elsif r.game_slug='dice' and (r.state->>'roll')::int in (0,9999) then k:='rare_dice_edge';
 elsif r.game_slug='roulette' and (select count(*)=3 and count(distinct state->>'number')=1 from (
  select state from public.casino_rounds where user_id=r.user_id and game_slug='roulette' and status::text='finished'
   and (finished_at,id)<=(r.finished_at,r.id) order by finished_at desc,id desc limit 3) x) then k:='rare_roulette_repeat';
 elsif r.game_slug='businka_slots' and exists(
  select from public.game_rule_versions v cross join lateral jsonb_array_elements(v.rules->'paylines') line
  cross join lateral jsonb_array_elements(r.state->'spins') spin
  where v.id=r.rule_version_id and (select count(distinct spin->'window'->>(i*3+(line->>i)::int))=1
   and count(spin->'window'->>(i*3+(line->>i)::int))=5 from generate_series(0,4) i)) then k:='rare_slots_line';
 elsif r.game_slug='higher_lower' and (select count(*)>=3 from jsonb_array_elements(r.state->'history') h where h->>'rank'='14') then k:='rare_hl_aces';
 end if;
 if k is not null then perform private.egg_award(r.user_id,k,r.id); end if;
end $$;
create or replace function private.egg_round_extra() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
 if new.status::text='finished' and (tg_op='INSERT' or old.status::text<>'finished') then perform private.egg_observe(new); end if;
 return null;
end $$;
create trigger casino_rounds_egg_extra after insert or update of status on public.casino_rounds for each row execute function private.egg_round_extra();
revoke all on function private.egg_observe(public.casino_rounds),private.egg_round_extra() from public,anon,authenticated,service_role;

-- Only a digest is stored for verification. The daily number is derived from a private
-- random secret, so it can be reconstructed for the 30-second office-only display.
create table private.egg_inventory(day date primary key,reveal_at timestamptz not null,expires_at timestamptz not null,code_hash bytea not null);
alter table private.egg_inventory enable row level security;
revoke all on private.egg_inventory from public,anon,authenticated,service_role;
create or replace function private.egg_inventory_code(d date) returns text
language sql stable security definer set search_path = '' as $$
 select lpad(((('x'||substr(encode(extensions.digest(secret||':inventory:'||d,'sha256'),'hex'),1,8))::bit(32)::bigint)%10000)::text,4,'0') from private.egg_word_secret where singleton
$$;
create or replace function private.egg_inventory_now(t timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d date:=(t at time zone 'Europe/Nicosia')::date; m int; e private.egg_inventory;
begin
 if extract(isodow from d)>5 then return null; end if;
 select (('x'||substr(encode(extensions.digest(secret||':inventory-time:'||d,'sha256'),'hex'),1,8))::bit(32)::bigint%420)::int into m from private.egg_word_secret where singleton;
 insert into private.egg_inventory values(d,(d+time '10:00'+m*interval '1 minute') at time zone 'Europe/Nicosia',(d+1)::timestamp at time zone 'Europe/Nicosia',extensions.digest(private.egg_inventory_code(d),'sha256')) on conflict do nothing;
 select * into e from private.egg_inventory where day=d;
 if t>=e.reveal_at and t<e.reveal_at+interval '30 seconds' then
  return jsonb_build_object('code',private.egg_inventory_code(d),'until',e.reveal_at+interval '30 seconds');
 end if;
 return null;
end $$;
create or replace function public.rpc_egg_tv_code(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me public.profiles; t timestamptz:=clock_timestamp(); e private.egg_inventory;
begin
 me:=private.caller();
 if not private.awards_eligible(me.id) then return private.err('not_eligible'); end if;
 select * into e from private.egg_inventory where day=(t at time zone 'Europe/Nicosia')::date;
 if e.day is null or t<e.reveal_at or t>=e.expires_at or coalesce(p_code,'') !~ '^[0-9]{4}$' or extensions.digest(p_code,'sha256')<>e.code_hash then return private.err('invalid_code'); end if;
 return private.egg_award(me.id,'tv_code');
end $$;
revoke all on function private.egg_inventory_code(date),private.egg_inventory_now(timestamptz) from public,anon,authenticated,service_role;
revoke all on function public.rpc_egg_tv_code(text) from public,anon,service_role;
grant execute on function public.rpc_egg_tv_code(text) to authenticated;

do $patch$
declare d text:=pg_get_functiondef('private.tv_broadcast_tick(timestamptz)'::regprocedure); n text:='''egg_feed'', private.tv_awards_feed()';
begin
 if position(n in d)=0 then raise exception 'inventory TV integration missing'; end if;
 execute replace(d,n,n||', ''egg_inventory'', private.egg_inventory_now(t)');
 d:=pg_get_functiondef('private.shop_public_tv(jsonb)'::regprocedure);
 n:='settings - ''ticker_custom''';
 if position(n in d)=0 then raise exception 'public TV privacy integration missing'; end if;
 execute replace(d,n,'settings - ''egg_inventory'' - ''ticker_custom''');
end $patch$;
do $patch$
declare d text:=pg_get_functiondef('public.rpc_egg_hunt()'::regprocedure); n text:='''id'',c.id,''kind'',c.kind';
begin
 if position(n in d)=0 then raise exception 'hunt integration missing'; end if;
 execute replace(d,n,'''hint'',c.hint,''section'',coalesce(c.section,case when c.kind=''rare'' then ''rare'' else ''site'' end),'||n);

end $patch$;
do $patch$
declare d text:=pg_get_functiondef('private.egg_tv_breaking(timestamptz)'::regprocedure);
begin
 if position('26 из 26' in d)=0 then raise exception 'meta breaking integration missing'; end if;
 -- A completed collection is described without a stale number; actual N/M remains in the catalogue RPC.
 execute replace(d,'26 из 26','весь каталог');
 d:=pg_get_functiondef('private.shop_public_tv(jsonb)'::regprocedure);
 if position('from jsonb_array_elements(settings->''egg_feed'') with ordinality x(e,n))' in d)=0 then raise exception 'public feed filter integration missing'; end if;
 execute replace(d,'from jsonb_array_elements(settings->''egg_feed'') with ordinality x(e,n))','from jsonb_array_elements(settings->''egg_feed'') with ordinality x(e,n) where e->>''kind''<>''achievement'')');
end $patch$;
create or replace function private.egg_rank(p_n bigint) returns text
language sql stable security definer set search_path = '' as $$
 select case when p_n >= (select count(*) from public.egg_catalog) then 'Главный археолог конторы'
 when p_n>=18 then 'Хранитель запасников' when p_n>=10 then 'Старший смотритель архива'
 when p_n>=5 then 'Младший раскопщик' when p_n>=1 then 'Стажёр-археолог' else 'Без допуска к раскопкам' end
$$;
do $patch$
declare d text:=pg_get_functiondef('private.egg_board()'::regprocedure);
begin
 if position('found>=26' in d)=0 then raise exception 'egg board integration missing'; end if;
 execute replace(d,'found>=26','found>=(select count(*) from public.egg_catalog)');
end $patch$;
revoke all on function private.ach_state(uuid),private.ach_list(uuid,jsonb),private.egg_award(uuid,text,uuid),private.egg_rank(bigint) from public,anon,authenticated,service_role;
notify pgrst,'reload schema';
-- Expose the catalogue size alongside every board entry, for office/public dashboards.
do $patch$
declare d text:=pg_get_functiondef('private.egg_board()'::regprocedure); n text:='''found'',found';
begin
 if position(n in d)=0 then raise exception 'egg board total integration missing'; end if;
 execute replace(d,n,n||', ''total'',(select count(*) from public.egg_catalog)');
end $patch$;
