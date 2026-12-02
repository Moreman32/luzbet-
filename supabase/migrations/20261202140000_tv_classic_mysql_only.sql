-- LuzBet TV: в эфир только известные анекдоты, чуть переделанные под MySQL.
-- 1) Генерация всегда просит тип «anekdot» (без «из жизни отдела» и «про коллегу»).
-- 2) Резервная библиотека: старые 75 классических анекдотов уходят в архив, вместо них 36 переделок под MySQL.
-- 3) Готовые шутки старого формата снимаются с очереди (status = 'rejected'), генерация пополнит запас.
-- Откат: supabase/rollback/tv_classic_mysql_only.sql

create or replace function public.svc_tv_show_context()
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
begin
  return jsonb_build_object(
    'settings', (select to_jsonb(s) - 'tv_password_hash' from public.tv_show_settings s where id),
    'kind', 'anekdot',
    'person', null,
    'topic', null,
    'liked', (select coalesce(jsonb_agg(jsonb_build_object('headline', headline, 'parts', parts)), '[]') from
              (select headline, parts from public.tv_show_jokes where rating = 1 and kind = 'anekdot' order by random() limit 8) x),
    'disliked', (select coalesce(jsonb_agg(headline), '[]') from (select headline from public.tv_show_jokes where rating = -1 order by created_at desc limit 8) x),
    'recent', (select coalesce(jsonb_agg(headline), '[]') from (select headline from public.tv_show_jokes where source = 'ai' order by created_at desc limit 30) x),
    'stock', (select count(*) from public.tv_show_jokes where status = 'ready' and source = 'ai'),
    'spent_today', (select coalesce(sum(cost), 0) from public.tv_show_log where at >= date_trunc('day', now() at time zone 'Asia/Nicosia') at time zone 'Asia/Nicosia'));
end $function$;

update public.tv_universe_nodes set status = 'archived', updated_at = now()
 where kind = 'lore' and data->>'editorial_kind' = 'fallback' and status = 'active' and slug like 'anekdot-classic-%';

insert into public.tv_universe_nodes(kind, slug, name, tags, classification, visibility, approval, status, source, data)
select 'lore', v.slug, v.name, array['classic','anekdot','mysql'], 'fiction', 'office', 'approved', 'active', 'editor', v.data
from (values
  ('anekdot-mysql-001', 'Штирлиц и автокоммит', jsonb_build_object('script', jsonb_build_object('headline', 'Штирлиц и автокоммит', 'program', 'investigation', 'body', 'Штирлиц открыл транзакцию — всё заблокировалось. Закрыл — разблокировалось. «Autocommit выключен», — догадался Штирлиц.'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-002', 'Стук в дверь', jsonb_build_object('script', jsonb_build_object('headline', 'Стук в дверь', 'program', 'investigation', 'body', 'В дверь к Штирлицу постучали ровно 1213 раз. «Дедлок», — догадался Штирлиц.'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-003', 'Его выдавали уши', jsonb_build_object('script', jsonb_build_object('headline', 'Его выдавали уши', 'program', 'investigation', 'body', 'Штирлиц склонился над slow log. Его выдавал SELECT *.'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-004', 'Последняя фраза', jsonb_build_object('script', jsonb_build_object('headline', 'Последняя фраза', 'program', 'investigation', 'body', 'Штирлиц знал, что в логе запоминается последняя строка. Поэтому перед уходом с прода он выполнил SELECT 1.'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-005', 'Петька, приборы', jsonb_build_object('script', jsonb_build_object('headline', 'Петька, приборы', 'program', 'sport', 'body', '«Петька, Seconds_Behind_Master?» — «Ноль, Василий Иваныч!» — «А реплика?» — «А реплика стоит».'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-006', 'Языков не знаю', jsonb_build_object('script', jsonb_build_object('headline', 'Языков не знаю', 'program', 'evening', 'body', '«Василий Иваныч, мастер-мастер потянешь?» — «Потяну». — «А сорок реплик?» — «Потяну». — «А ClickHouse?» — «Нет, Петька. Там SQL другой».'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-007', 'Приходит DBA к врачу', jsonb_build_object('script', jsonb_build_object('headline', 'Приходит DBA к врачу', 'program', 'science', 'body', '«Доктор, запускаю этот запрос — тормозит, этот — тормозит, и вот этот тоже». Доктор посмотрел конфиг: «У вас innodb_buffer_pool_size по умолчанию».'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-008', 'Провалы в памяти', jsonb_build_object('script', jsonb_build_object('headline', 'Провалы в памяти', 'program', 'science', 'body', 'Реплика у врача: «Доктор, у меня провалы в памяти». — «И давно?» — «Seconds_Behind_Master: NULL».'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-009', 'Присаживайтесь оба', jsonb_build_object('script', jsonb_build_object('headline', 'Присаживайтесь оба', 'program', 'science', 'body', 'Сервер у психиатра: «Доктор, мне кажется, что я мастер». — «Присаживайтесь оба». В мастер-мастере это называется split brain.'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-010', 'Два стакана', jsonb_build_object('script', jsonb_build_object('headline', 'Два стакана', 'program', 'evening', 'body', 'DBA перед сном делает два бэкапа. Один — на случай, если ночью придётся восстанавливаться. Второй пустой — на случай, если не придётся. Какой из них какой, он не проверял.'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-011', 'Батон и яйца', jsonb_build_object('script', jsonb_build_object('headline', 'Батон и яйца', 'program', 'shopping', 'body', 'Жена пишет DBA: «Купи батон. Если будут яйца — возьми десяток». Он приносит десять батонов: «Сама виновата. AND выполняется раньше OR, скобки надо ставить».'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-012', 'Осторожно, школа', jsonb_build_object('script', jsonb_build_object('headline', 'Осторожно, школа', 'program', 'news', 'body', '«Вовочка, почему опоздал?» — «Там висело: Waiting for table metadata lock. Я и ждал».'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-013', 'Тестировщик в баре', jsonb_build_object('script', jsonb_build_object('headline', 'Тестировщик в баре', 'program', 'evening', 'body', 'Тестировщик заказывает в баре 0 кружек, −1 кружку, 99999999999 кружек и кружку ''; DROP TABLE orders; --. Бар выдержал. Первый настоящий гость заказал пиво с эмодзи — бар упал: utf8, а не utf8mb4.'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-014', 'SQL-запрос заходит в бар', jsonb_build_object('script', jsonb_build_object('headline', 'SQL-запрос заходит в бар', 'program', 'evening', 'body', 'SQL-запрос заходит в бар, подходит к двум столикам: «Можно к вам присоединиться?» Через час он всё ещё ищет, где они сидят. Индексов на столиках нет.'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-015', 'Стакан наполовину', jsonb_build_object('script', jsonb_build_object('headline', 'Стакан наполовину', 'program', 'weather', 'body', 'Оптимист видит, что диск заполнен наполовину. Пессимист — что наполовину пуст. DBA видит, как растёт binlog, и знает: завтра спорить будет не о чем.'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-016', 'Книга про дедлоки', jsonb_build_object('script', jsonb_build_object('headline', 'Книга про дедлоки', 'program', 'news', 'body', 'DBA в библиотеке: «Мне книгу про дедлоки». Библиотекарь: «Сначала верните ту, что у вас». — «А вы сначала дайте эту». Через 50 секунд их обоих выгнал охранник InnoDB.'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-017', 'Откликается на Счастливчик', jsonb_build_object('script', jsonb_build_object('headline', 'Откликается на Счастливчик', 'program', 'news', 'body', 'Объявление: «Пропала реплика. Отстаёт на шесть часов, GTID разъехались, ibdata1 на 400 гигабайт». И ниже: «Откликается на имя Hot Standby».'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-018', 'Ну и зачем?', jsonb_build_object('script', jsonb_build_object('headline', 'Ну и зачем?', 'program', 'court', 'body', 'DBA убил транзакцию, которая висела весь день. Через восемь часов откат закончился, и транзакция спросила: «Ну и зачем ты это сделал?»'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-019', 'Всё произошло так быстро', jsonb_build_object('script', jsonb_build_object('headline', 'Всё произошло так быстро', 'program', 'investigation', 'body', 'Запрос ограбили два full scan. Следователь: «Опишите преступников». — «Не помню, всё произошло так быстро». Следователь открыл slow log: сорок минут.'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-020', 'А сколько надо?', jsonb_build_object('script', jsonb_build_object('headline', 'А сколько надо?', 'program', 'finance', 'body', 'Сколько строк в таблице? Разработчик: «COUNT(*) — миллион». Аналитик: «information_schema говорит восемьсот тысяч». DBA закрывает дверь и шёпотом: «А сколько надо?»'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-021', 'Зато быстро', jsonb_build_object('script', jsonb_build_object('headline', 'Зато быстро', 'program', 'news', 'body', 'Собеседование: «Ваша сильная сторона?» — «Очень быстрые запросы». — «Покажите». — «SELECT … LIMIT 10». — «Без ORDER BY строки каждый раз разные». — «Зато быстро».'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-022', 'Мост до Гавайев', jsonb_build_object('script', jsonb_build_object('headline', 'Мост до Гавайев', 'program', 'evening', 'body', 'DBA поймал золотую рыбку: «Хочу мост до Гавайев». — «Сложно, давай другое». — «Объясни, почему оптимизатор не берёт мой индекс». Рыбка помолчала: «Мост тебе в две полосы или в четыре?»'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-023', 'Ватсон, что вы видите?', jsonb_build_object('script', jsonb_build_object('headline', 'Ватсон, что вы видите?', 'program', 'investigation', 'body', 'Холмс и Ватсон смотрят графики. «Ватсон, что вы видите?» — «Запросов ноль, ошибок ноль, нагрузка ноль. Идеальная ночь!» — «Ватсон, у нас упал мастер».'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-024', 'Армянское радио про ALTER', jsonb_build_object('script', jsonb_build_object('headline', 'Армянское радио про ALTER', 'program', 'news', 'body', 'Армянское радио спрашивают: можно ли сделать ALTER TABLE на проде днём? Отвечаем: можно. Но только один раз.'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-025', 'Армянское радио про репликацию', jsonb_build_object('script', jsonb_build_object('headline', 'Армянское радио про репликацию', 'program', 'news', 'body', 'Армянское радио спрашивают: чем мастер-мастер отличается от мастер-слейва? Отвечаем: в мастер-слейве при аварии виноват один, а в мастер-мастере — оба.'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-026', 'Встречаются две транзакции', jsonb_build_object('script', jsonb_build_object('headline', 'Встречаются две транзакции', 'program', 'sport', 'body', 'Встречаются две транзакции в узком индексе. Первая: «Пропустите». Вторая: «Только после вас». Через 50 секунд InnoDB: «Обе на выход».'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-027', 'Неуловимый индекс', jsonb_build_object('script', jsonb_build_object('headline', 'Неуловимый индекс', 'program', 'investigation', 'body', 'Неуловимый индекс idx_tmp_2017. Почему неуловимый? Ни один EXPLAIN его ни разу не видел. — Почему? — Да кому он нужен.'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-028', 'Работает — не трогай', jsonb_build_object('script', jsonb_build_object('headline', 'Работает — не трогай', 'program', 'evening', 'body', 'Сын: «Папа, почему у нас в базе дата 0000-00-00?» DBA, не отрываясь от монитора: «Работает? Вот и не трогай».'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-029', 'Ёжик в тумане', jsonb_build_object('script', jsonb_build_object('headline', 'Ёжик в тумане', 'program', 'weather', 'body', 'Ёжик шёл сквозь туман и наткнулся на сервер. «Лошадка!» — обрадовался ёжик. «Реплика», — устало ответил сервер и отстал ещё на пять секунд.'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-030', 'Письмо Деду Морозу', jsonb_build_object('script', jsonb_build_object('headline', 'Письмо Деду Морозу', 'program', 'evening', 'body', 'Мальчик пишет Деду Морозу: «Хочу велосипед и чтобы папа приходил с работы вовремя». Ответ: «Велосипед будет. А папа у тебя DBA, и в пятницу у них релиз».'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-031', '10 типов DBA', jsonb_build_object('script', jsonb_build_object('headline', '10 типов DBA', 'program', 'science', 'body', 'Есть 10 типов DBA: те, кто понимает utf8mb4, и те, у кого в именах клиентов одни вопросики.'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-032', 'Что джуну хорошо', jsonb_build_object('script', jsonb_build_object('headline', 'Что джуну хорошо', 'program', 'news', 'body', 'Что джуну SELECT *, то DBA — ночное дежурство.'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-033', 'Повторить', jsonb_build_object('script', jsonb_build_object('headline', 'Повторить', 'program', 'weather', 'body', 'В инструкции по восстановлению написано: «Остановить реплику, применить binlog, повторить». DBA начал в понедельник. Мы до сих пор ждём.'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-034', 'Дятел и цивилизация', jsonb_build_object('script', jsonb_build_object('headline', 'Дятел и цивилизация', 'program', 'science', 'body', 'Если бы строители строили дома так, как у нас написаны хранимые процедуры, первый же дятел запустил бы курсор на две тысячи строк и положил весь квартал.'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-035', 'Купил мужик шляпу', jsonb_build_object('script', jsonb_build_object('headline', 'Купил мужик шляпу', 'program', 'shopping', 'body', 'Поставил DBA на прод конфиг из статьи «MySQL за 5 минут». А он ему как раз. Ровно на пять минут.'), 'editorial_kind', 'fallback')),
  ('anekdot-mysql-036', 'Чапаев и бэкапы', jsonb_build_object('script', jsonb_build_object('headline', 'Чапаев и бэкапы', 'program', 'sport', 'body', '«Петька, бэкап есть?» — «Есть, Василий Иваныч!» — «А восстанавливали?» — «Так он же есть!»'), 'editorial_kind', 'fallback'))
) as v(slug, name, data)
on conflict (slug) do update set name = excluded.name, data = excluded.data, status = 'active', approval = 'approved', updated_at = now();

update public.tv_show_jokes set status = 'rejected' where status = 'ready';
