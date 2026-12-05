-- 2026-12-05: эфир и по субботам; викторина и челлендж часа включены;
-- спецраунд HL ведущего — цель по чистому выигрышу ≥ 1600 ЛК (раньше по выплате, при малом балансе выходило < 1500).
update public.tv_show_settings set weekdays = array[1, 2, 3, 4, 5, 6] where id;
update public.system_settings set value = 'true' where key in ('tv_quiz', 'tv_challenge');
do $$
declare d text := pg_get_functiondef('private.tv_hostbet_special(timestamptz)'::regprocedure);
  a text := 'exit when div(r.bet_total * 97 * g.path_den, 100 * g.path_num) >= target and g.wins > 0;';
begin
  if position(a in d) = 0 then return; end if;
  d := replace(d, a, 'exit when div(r.bet_total * 97 * g.path_den, 100 * g.path_num) - r.bet_total >= target and g.wins > 0;');
  execute d;
end $$;
