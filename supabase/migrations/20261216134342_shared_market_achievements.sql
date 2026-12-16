-- Mirror exchange awards already paid by the market. Never post another transaction.
set local lock_timeout='3s';
alter table public.achievements drop constraint achievements_reward_check,
 add constraint achievements_reward_check check(reward>0 or (reward=0 and id ~ '^exchange_[0-9]+$'));
insert into public.achievements(id,sort,icon,title,description,reward,goal,hidden) values
 ('exchange_0',5000,'📈','Мамкин инвестор','Купить акцию',1,1,false),
 ('exchange_1',5001,'🏢','Генеральный директор','Открыть компанию',2,1,false),
 ('exchange_2',5002,'🤝','Первый акционер','Привлечь инвестора',1,1,false),
 ('exchange_3',5003,'📦','Верю в тебя','Держать 10 акций одной компании',2,10,false),
 ('exchange_4',5004,'🧻','Бумажные руки','Продать через 30–60 минут',0,1,false),
 ('exchange_5',5005,'💎','Алмазные руки','Держать пакет три дня',5,3,false),
 ('exchange_6',5006,'🗂','Корзина коллег','Держать акции трёх компаний',3,3,false),
 ('exchange_7',5007,'💰','Первый плюс','Закрыть продажу с прибылью',1,1,false),
 ('exchange_8',5008,'🪙','Креветка','Получить ровно 1 ЛК прибыли за продажу',4,1,false),
 ('exchange_9',5009,'🐋','Кит','Владеть минимум 30% выпуска',3,1,false),
 ('exchange_10',5010,'📉','Красный портфель','Две убыточные позиции без прибыльных',0,1,false),
 ('exchange_11',5011,'🌱','Зелёный портфель','Две прибыльные позиции без убыточных',1,1,false),
 ('exchange_12',5012,'💵','Баффет из бухгалтерии','Заработать 1 000 ЛК на продажах',7,1000,false),
 ('exchange_13',5013,'🚀','В пять раз','Продать за пятикратную себестоимость',10,1,false),
 ('exchange_14',5014,'👥','Собрание акционеров','Привлечь двух акционеров',5,2,false),
 ('exchange_15',5015,'👑','Совет директоров','Привлечь трёх акционеров',8,3,false),
 ('exchange_16',5016,'🛟','Отрицательный рост','Пережить просадку компании на 50%',0,1,false),
 ('exchange_17',5017,'🔑','Последний звонок','Закрыть компанию',1,1,false),
 ('exchange_18',5018,'🔁','Второй сезон','Повторно выйти на рынок',3,2,false),
 ('exchange_19',5019,'🏙','Олигарх районного масштаба','Открыть корпорацию',10,1,false),
 ('exchange_20',5020,'📊','Волк с бухгалтерии','Продать в 50 разных интервалах по компаниям',5,50,false),
 ('exchange_21',5021,'💸','Пассивный доход','Получить дивиденды',2,1,false),
 ('exchange_22',5022,'🔎','Последний оптимист','Купить самую дешёвую акцию',1,1,false),
 ('exchange_23',5023,'⏱','Доверительное управление','Исполнить заявку автоматически',2,1,false),
 ('exchange_24',5024,'🏦','Капитализация','Достичь 10 000 ЛК по выпущенным акциям',7,10000,false),
 ('exchange_25',5025,'🪜','Новая вывеска','Повысить уровень компании',2,1,false),
 ('exchange_26',5026,'♻','На развитие','Реинвестировать комиссию',1,1,false),
 ('exchange_27',5027,'💼','Мой первый оборот','Собрать 10 ЛК комиссии',2,10,false),
 ('exchange_28',5028,'📆','Десятая сделка','Продать в 10 разных интервалах по компаниям',1,10,false),
 ('exchange_29',5029,'🟢','Поймал дно','Держать позицию с прибылью от 20%',2,1,false),
 ('exchange_30',5030,'🔴','Купил на хаях','Держать позицию с убытком от 20%',0,1,false),
 ('exchange_31',5031,'🤝','Дружба дружбой','Продать акции двух компаний',2,2,false),
 ('exchange_32',5032,'🧺','Крупный план','Вложить 500 ЛК в портфель',3,500,false),
 ('exchange_33',5033,'⚖','Спасибо, что живой','Вернуть при продаже точную себестоимость',5,1,false),
 ('exchange_34',5034,'🛠','Возвращение','Восстановить 90% пика после падения вдвое',7,1,false),
 ('exchange_35',5035,'🧱','С запасом','Пополнить резерв компании',1,1,false),
 ('exchange_36',5036,'🔮','Почти инсайдер','Продать за сутки до падения от 30%',0,1,false),
 ('exchange_37',5037,'📡','Я же говорил','Дождаться роста на 50% за сутки после покупки',5,1,false),
 ('exchange_38',5038,'💥','Спонсор банкротства','Закрыть позицию с потерей от 70%',0,1,false),
 ('exchange_39',5039,'💸','Подушка безопасности','Получить 100 ЛК дивидендами',10,100,false),
 ('exchange_40',5040,'🗓','Пенсионный фонд','Держать акцию неделю',5,7,false),
 ('exchange_41',5041,'🏆','Финансовая независимость','Заработать 5 000 ЛК на продажах',15,5000,false),
 ('exchange_42',5042,'🌙','Торговал во сне','Автоматическая продажа с 00 до 06 по Кипру',0,1,false),
 ('exchange_43',5043,'🎟','Последний пассажир','Купить последнюю акцию и держать полчаса',0,1,false),
 ('exchange_44',5044,'⚓','Советский вкладчик','Удержать позицию при убытке 80%',0,1,false),
 ('exchange_45',5045,'🛟','Спасательный круг','Поддержать компанию при санации',0,1,false),
 ('exchange_46',5046,'👥','Народное предприятие','Привлечь четырёх акционеров одновременно',10,4,false),
 ('exchange_47',5047,'📈','Уоррен из бухгалтерии','Удвоить стоимость открытого портфеля',5,1,false),
 ('exchange_48',5048,'🌊','Снова здорово','Вернуться к прибыли после просадки открытого пакета на 50%',0,1,false),
 ('exchange_49',5049,'📢','Пресс-служба','Опубликовать обращение директора',0,1,false),
 ('exchange_50',5050,'📄','На всех хватит','Провести дополнительный выпуск',0,1,false),
 ('exchange_51',5051,'💼','По доброй воле','Продать акцию по программе выкупа',0,1,false),
 ('exchange_52',5052,'🎁','Щедрый директор','Распределить спецдивиденды',0,1,false),
 ('exchange_53',5053,'🥇','Лучший директор','Победить в пятничном рейтинге',5,1,false),
 ('exchange_54',5054,'🔔','Обзор рынка','Подписаться на три компании',0,3,false),
 ('exchange_55',5055,'⏳','Долгая дистанция','Держать акцию 30 дней',10,30,false),
 ('exchange_56',5056,'🏛','Триумвират','Продать с прибылью акции трёх компаний',5,3,false),
 ('exchange_57',5057,'🎯','Стратег','Продать с прибылью по пяти заявкам',5,5,false),
 ('exchange_58',5058,'⭐','Пять звёзд','Держать акции двух компаний неделю',0,2,false),
 ('exchange_59',5059,'🌱','Стабильный рост','Завершить три дня подряд с прибылью от игр',5,3,false);

create function private.sync_market_badges(market jsonb) returns void
language sql set search_path='' as $$
 insert into public.user_achievements(user_id,achievement_id,earned_at,reward)
 select m.player,a.id,to_timestamp(b.value::double precision/1000),a.reward
 from jsonb_array_elements(market->'users') u
 join private.exchange_members m on m.slot=(u->>'id')::int
 cross join lateral jsonb_each_text(u->'badges') b
 join public.achievements a on a.id='exchange_'||b.key
 on conflict (user_id,achievement_id) do nothing
$$;
create function private.mirror_market_badges() returns trigger
language plpgsql set search_path='' as $$
begin
 perform private.sync_market_badges(new.body);
 return new;
end $$;
revoke all on function private.sync_market_badges(jsonb),private.mirror_market_badges() from public,anon,authenticated,service_role;
create trigger mirror_market_badges after update of body on private.exchange_live
 for each row when (old.body->'awards' is distinct from new.body->'awards'
     or jsonb_path_query_array(old.body,'$.users[*].badges') is distinct from jsonb_path_query_array(new.body,'$.users[*].badges'))
 execute function private.mirror_market_badges();
select private.sync_market_badges(body) from private.exchange_live;

-- Merge progress for display only. Do not populate ach_state.done.
do $patch$
declare d text:=pg_get_functiondef('private.ach_list(uuid,jsonb)'::regprocedure);
 needle text:=$n$st->'progress'->a.id$n$;
begin
 if position(needle in d)=0 then raise exception 'Unexpected achievement format'; end if;
 execute replace(d,needle,$r$case when a.id ~ '^exchange_[0-9]+$' then
   case when u.earned_at is not null then to_jsonb(a.goal)
        else coalesce((select x.body->'marketProgress'->m.slot->(substr(a.id,10)::int)
          from private.exchange_members m cross join private.exchange_live x
          where m.player=p_user and x.k=1),'0'::jsonb) end
   else st->'progress'->a.id end$r$);
end $patch$;
