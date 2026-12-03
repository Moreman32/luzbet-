-- LuzBet TV: повтор раунда ведущего «как на сайте». Телевизор открывает настоящую страницу игры
-- (replay.html) и проигрывает сохранённый раунд. Эта функция отдаёт всё, что нужно для повтора,
-- и только для завершённых раундов ведущего (его ставки и так показываются в эфире).
create or replace function public.rpc_tv_host_round(p_round uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare r public.casino_rounds;
begin
  select * into r from public.casino_rounds where id = p_round;
  if r.id is null or r.status::text <> 'finished'
     or r.user_id is distinct from (select user_id from public.tv_host_state where id) then
    return jsonb_build_object('ok', false, 'error', 'round_not_found');
  end if;
  return jsonb_build_object('ok', true,
    'round', private.round_public(r),
    'request', r.request,
    'rules', jsonb_build_object('id', r.rule_version_id, 'rules', (select rules from public.game_rule_versions where id = r.rule_version_id)),
    'actions', (select coalesce(jsonb_agg(jsonb_build_object('seq', a.seq, 'action', a.action, 'payload', a.payload) order by a.seq), '[]')
                from public.casino_actions a where a.round_id = r.id),
    'deck', case r.game_slug
      when 'blackjack' then (select to_jsonb(g.deck) from private.blackjack_games g where g.round_id = r.id)
      when 'higher_lower' then (select to_jsonb(g.deck) from private.hl_games g where g.round_id = r.id)
      else null end);
end $$;
revoke all on function public.rpc_tv_host_round(uuid) from public;
grant execute on function public.rpc_tv_host_round(uuid) to anon, authenticated;
