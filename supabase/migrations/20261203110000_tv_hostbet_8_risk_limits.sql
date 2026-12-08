-- Ведущий: стоп-лосс −30% банка выпуска, ставка не больше остатка до стоп-лосса и не больше 15% баланса
-- (Мартингейл больше не может разогнаться до половины банка за один выпуск). Ва-банк при балансе < 200 — как раньше.
do $$
declare d text := pg_get_functiondef('private.tv_hostbet_frame(timestamptz)'::regprocedure);
begin
  if position('seg_net <= -(start_bal * 0.5)' in d) = 0 or position('    stake := least(stake, bal, 5000);' in d) = 0 then
    raise exception 'tv_hostbet_frame: fragments not found';
  end if;
  d := replace(d, 'seg_net <= -(start_bal * 0.5)', 'seg_net <= -(start_bal * 0.3)');
  d := replace(d, '    stake := least(stake, bal, 5000);',
    '    stake := least(stake, bal, 5000);
    if mood <> ''desperate'' then
      stake := greatest(10, least(stake, round((start_bal * 0.3 + seg_net) / 10) * 10, round(bal * 0.15 / 10) * 10));
    end if;');
  execute d;
end $$;
update public.tv_host_lines set body = replace(body, 'Минус половина банка', 'Минус треть банка') where phase = 'outro' and outcome = 'stop_loss';
