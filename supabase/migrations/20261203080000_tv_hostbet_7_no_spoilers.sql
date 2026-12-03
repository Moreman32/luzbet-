-- LuzBet TV: «Ставка ведущего». Часть 7: без спойлеров.
-- • Мысль перед ставкой считается ДО ставки: {баланс}, {ставка}, {лошадь} — значения на момент ставки,
--   раньше туда попадали баланс и лошадь уже после раунда.
-- • Заголовок блэкджека больше не говорит «блэкджек с раздачи» до анимации.
create or replace function private._patch(fn regprocedure, old text, new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(fn);
begin
  if position(old in d) = 0 then raise exception 'patch: fragment not found in %: %', fn, left(old, 80); end if;
  execute replace(d, old, new);
end $$;

select private._patch('private.tv_hostbet_frame(timestamptz)',
  '    play := private.tv_host_play(st.user_id, game, mood, stake);',
  '    vars := vars || jsonb_build_object(''ставка'', private.tv_host_money(stake), ''баланс'', private.tv_host_money(bal), ''стратегия'', strategy,
      ''лошадь'', coalesce((select rules -> ''horses'' -> (case mood when ''cocky'' then 4 when ''tilt'' then 5 when ''desperate'' then 7 else 0 end) ->> ''name''
                          from public.game_rule_versions where game_slug = ''horse'' and is_current), ''лошадь''));
    think := coalesce(private.tv_host_line(''think'', game, mood, null, vars), private.tv_host_line(''think'', null, null, null, vars), ''Ставлю. Объяснять долго.'');
    play := private.tv_host_play(st.user_id, game, mood, stake);');
select private._patch('private.tv_hostbet_frame(timestamptz)',
  '    think := coalesce(private.tv_host_line(''think'', game, mood, null, vars), private.tv_host_line(''think'', null, null, null, vars), ''Ставлю. Объяснять долго.'');
    react :=',
  '    react :=');
select private._patch('private.tv_host_play(uuid,text,text,bigint)',
  'case when (r.state -> ''hands'' -> 0 ->> ''result'') = ''blackjack'' then ''блэкджек с раздачи'' else ''у дилера блэкджек с раздачи'' end',
  '''играю по базовой стратегии''');

drop function private._patch(regprocedure, text, text);
