-- Keep completed challenges and their ledger keys intact.
update public.tv_challenge_templates set enabled=false where game_slug='businka_slots';
update public.tv_challenge_templates set min_mult=null, min_net=1,
 title='Попасть в одно число рулетки и закончить раунд в плюсе' where id='roulette_straight';
update public.tv_challenge_templates set min_mult=null where id='bj_natural';
update public.tv_challenge_templates set title='Получить от 1 000 ЛК чистой прибыли за раунд' where id='big_win';

insert into public.tv_challenge_templates(id,title,game_slug,min_mult,min_net,min_bet,reward) values
 ('keno_pair','Угадать хотя бы два числа в «Кено»','keno',null,1,20,300),
 ('keno_triple','Угадать все три числа в «Кено»','keno',null,1,10,750),
 ('coins_unanimous','Угадать единогласный итог в «Совете директоров» (0 или 3 орла)','coins',null,1,20,500),
 ('bj_double','Выиграть удвоенную руку в блэкджеке','blackjack',null,null,20,350),
 ('mines_five','Открыть хотя бы 5 клеток в «Сапёре» и забрать выигрыш','mines',null,1,20,250),
 ('hl_four','Угадать 4 раза подряд или больше и забрать выигрыш в «Больше / Меньше»','higher_lower',null,1,20,350),
 ('dice_risk','Выиграть на кубике с шансом до 20% включительно','dice',null,1,20,350),
 ('plinko_edge','Попасть в один из двух крайних карманов с любой стороны в «Плинко»','plinko',null,1,20,600),
 ('horse_zhdun','Закончить скачки в плюсе при победе Ждуна (№8)','horse',null,1,20,450),
 ('roulette_zero','Выйти в плюс на зеро в рулетке','roulette',null,1,10,600),
 ('crash_five','Забрать от ×5 в «Крэше»','crash',5,null,20,350),
 ('net_250','Получить от 250 ЛК чистой прибыли за раунд в любой игре',null,null,250,10,350),
 ('bj_21','Взять 21 очко тремя картами и выиграть руку в блэкджеке','blackjack',null,1,20,450),
 ('bj_split','Выиграть обе руки после разделения в блэкджеке','blackjack',null,1,20,650),
 ('keno_even','В «Кено» выбрать только чётные числа и угадать хотя бы два','keno',null,1,20,350),
 ('keno_opener','Угадать первые два шара тиража «Кено»','keno',null,1,20,500),
 ('coins_mirror','Угадать число орлов при чередовании сторон в «Совете директоров»','coins',null,1,20,350),
 ('coins_late','Угадать один орёл, выпавший на последней монете в «Совете директоров»','coins',null,1,20,400),
 ('roulette_twins','Выиграть в рулетке, когда выпало 11, 22 или 33','roulette',null,1,20,450),
 ('roulette_sevens','Выйти в плюс на числе, кратном семи (7–35), в рулетке','roulette',null,1,20,400),
 ('horse_duo','Выиграть на скачках, где №1 и №2 заняли первые два места в любом порядке','horse',null,1,20,400),
 ('horse_upset','Выиграть на скачках, где фаворит №1 остался за пределами тройки','horse',null,1,20,350),
 ('dice_low','Выиграть на кубике с результатом ниже 5,00','dice',null,1,20,500),
 ('dice_mid','Выиграть на кубике с результатом от 45,00 до 54,99','dice',null,1,20,350),
 ('mines_frame','Открыть четыре угла поля с 3+ минами и забрать выигрыш','mines',null,1,20,350),
 ('mines_cross','Открыть обе диагонали в «Сапёре» и забрать выигрыш','mines',null,1,20,400),
 ('hl_ace','Забрать выигрыш на тузе в «Больше / Меньше»','higher_lower',null,1,20,500),
 ('hl_red','После 3+ верных прогнозов забрать выигрыш на красной карте в «Больше / Меньше»','higher_lower',null,1,20,400),
 ('crash_close','В «Крэше» забрать от ×2 за 0,25 или меньше до падения','crash',null,1,20,500),
 ('crash_triple','Забрать ровно ×3,33 в «Крэше»','crash',null,1,20,300),
 ('plinko_left','В «Плинко» на среднем риске выиграть слева от центра','plinko',null,1,20,350),
 ('plinko_right','В «Плинко» на высоком риске выиграть справа от центра','plinko',null,1,20,400);

-- Vacate only unresolved, unavailable hours. The normal TV tick fills the current hour.
delete from public.tv_challenges c where winner_id is null and ends_at>now()
 and game_slug is not null and not exists (
 select from public.game_definitions g where g.slug=c.game_slug and g.status='enabled');

create or replace function private.tv_challenge_ensure(ss public.tv_show_settings, t timestamptz default now())
returns void language plpgsql security definer set search_path to '' as $$
declare hs timestamptz := date_trunc('hour', t at time zone 'Asia/Nicosia') at time zone 'Asia/Nicosia'; tp public.tv_challenge_templates;
begin
  if not coalesce((private.setting('tv_challenge', 'true'::jsonb))::text::boolean, true) or not private.tv_show_window(ss, t)
     or exists (select 1 from public.tv_challenges where hour_start = hs) then return; end if;
  -- Avoid the last twenty templates and the last three games when possible.
  with recent as (
    select template_id, game_slug, row_number() over(order by hour_start desc) pos
    from public.tv_challenges where hour_start < hs order by hour_start desc limit 20
  )
  select x.* into tp from public.tv_challenge_templates x
  where x.enabled and (x.game_slug is null or exists (
    select from public.game_definitions g where g.slug=x.game_slug and g.status='enabled'))
  order by exists(select from recent where template_id=x.id),
           exists(select from recent where pos<=3 and game_slug is not distinct from x.game_slug),
           (select min(pos) from recent where template_id=x.id) desc, random()
  limit 1;
  if tp.id is null then select * into tp from public.tv_challenge_templates where enabled order by random() limit 1; end if;
  if tp.id is null then return; end if;
  insert into public.tv_challenges (template_id, hour_start, ends_at, title, game_slug, min_mult, min_net, min_bet, reward)
  values (tp.id, hs, hs + interval '1 hour', tp.title, tp.game_slug, tp.min_mult, tp.min_net, tp.min_bet, tp.reward)
  on conflict (hour_start) do nothing;
end $$;

create or replace function private.tv_challenge_round_finished() returns trigger language plpgsql security definer set search_path to '' as $$
declare c public.tv_challenges; t timestamptz := coalesce(new.finished_at, now());
begin
  if not (new.status::text = 'finished' and old.status::text <> 'finished') then return null; end if;
  begin
    if exists (select 1 from public.tv_host_state where user_id = new.user_id)
       or not exists (select 1 from public.profiles where id = new.user_id and status <> 'disabled') then return null; end if;
    if not exists(select from public.game_definitions where slug=new.game_slug and status='enabled')
       then return null; end if;
    select * into c from public.tv_challenges x
     where x.hour_start <= t and x.ends_at > t and x.winner_id is null
       and (x.game_slug is null or x.game_slug = new.game_slug)
       and new.bet_total >= x.min_bet
       and (x.min_mult is null or new.payout >= new.bet_total * x.min_mult)
       and (x.min_net is null or new.payout - new.bet_total >= x.min_net)
       and case x.template_id
         when 'roulette_straight' then exists(select from jsonb_array_elements(new.state->'lines') l
           where l->>'t'='straight' and (l->>'win')::numeric>0)
         when 'bj_natural' then new.state @> '{"hands":[{"result":"blackjack"}]}'::jsonb
         when 'bj_double' then new.state @> '{"hands":[{"doubled":true,"result":"win"}]}'::jsonb
         when 'keno_pair' then (new.state->>'hits')::int>=2
         when 'keno_triple' then (new.state->>'hits')::int=3
         when 'coins_unanimous' then (new.state->>'hits')::int in (0,3)
         when 'mines_five' then new.state->>'phase'='CASHED' and jsonb_array_length(new.state->'revealed')>=5
         when 'hl_four' then new.state->>'phase'='CASHED' and (new.state->>'wins')::int>=4
         when 'dice_risk' then (new.state->>'chance')::numeric<=20
         when 'plinko_edge' then (new.state->>'bucket')::int in (0,1,11,12)
         when 'horse_zhdun' then new.state->>'winner'='7'
         when 'roulette_zero' then new.state->>'number'='0'
         when 'bj_21' then exists(select from jsonb_array_elements(new.state->'hands') h where h->>'result'='win' and h->>'total'='21' and jsonb_array_length(h->'cards')=3)
         when 'bj_split' then new.state#>>'{hands,0,result}'='win' and new.state#>>'{hands,1,result}'='win'
         when 'keno_even' then (new.state->>'hits')::int>=2 and new.state->'picks' <@ '[2,4,6,8,10]'::jsonb
         when 'keno_opener' then new.state->'picks' @> jsonb_build_array(new.state#>'{draws,0}',new.state#>'{draws,1}')
         when 'coins_mirror' then new.state->'draws' in ('[1,0,1]'::jsonb,'[0,1,0]'::jsonb)
         when 'coins_late' then new.state->'draws'='[0,0,1]'::jsonb
         when 'roulette_twins' then new.state->>'number' in ('11','22','33')
         when 'roulette_sevens' then new.state->>'number' in ('7','14','21','28','35')
         when 'horse_duo' then new.state#>>'{order,0}' in ('0','1') and new.state#>>'{order,1}' in ('0','1')
         when 'horse_upset' then not (jsonb_build_array(new.state#>'{order,0}',new.state#>'{order,1}',new.state#>'{order,2}') @> '[0]'::jsonb) and new.state->'order' is not null
         when 'dice_low' then (new.state->>'roll')::int<500
         when 'dice_mid' then (new.state->>'roll')::int between 4500 and 5499
         when 'mines_frame' then (new.state->>'mines')::int>=3 and new.state->'revealed' @> '[0,4,20,24]'::jsonb
         when 'mines_cross' then new.state->'revealed' @> '[0,6,12,18,24,4,8,16,20]'::jsonb
         when 'hl_ace' then new.state#>>'{current,rank}'='14'
         when 'hl_red' then (new.state->>'wins')::int>=3 and new.state#>>'{current,suit}' in ('H','D')
         when 'crash_close' then (new.state->>'cashout')::numeric>=2 and (new.state->>'crash')::numeric-(new.state->>'cashout')::numeric between 0 and 0.25
         when 'crash_triple' then (new.state->>'cashout')::numeric=3.33
         when 'plinko_left' then new.state->>'risk'='medium' and (new.state->>'bucket')::int<6
         when 'plinko_right' then new.state->>'risk'='high' and (new.state->>'bucket')::int>6
         else true end
     for update skip locked;
    if c.id is null then return null; end if;
    update public.tv_challenges set winner_id = new.user_id, round_id = new.id, won_at = t where id = c.id and winner_id is null;
    if found then
      perform private.post_tx(new.user_id, c.reward, 'bonus', 'challenge:' || c.id, new.id,
        jsonb_build_object('kind', 'challenge', 'challenge', c.id, 'template', c.template_id));
    end if;
  exception when others then
    raise warning 'tv_challenge_round_finished: %', sqlerrm;
  end;
  return null;
end $$;

-- Exclude retired rounds from both incremental and full achievement calculations.
-- Invalidate only affected derived caches. Existing awards and balances stay intact.
do $refresh$
declare fn regprocedure; body text;
begin
  foreach fn in array array['private.perf_delta(uuid,uuid[])'::regprocedure,
                             'private.perf_series(uuid)'::regprocedure] loop
    body:=pg_get_functiondef(fn);
    if strpos(body,'from public.casino_rounds where user_id')=0 then
      raise exception 'Unexpected round source in %',fn;
    end if;
    execute replace(body,'from public.casino_rounds where user_id',
      $$from public.casino_rounds where game_slug <> 'businka_slots' and user_id$$);
  end loop;
  delete from private.perf_progress where (facts->'games') ? 'businka_slots';
end $refresh$;
