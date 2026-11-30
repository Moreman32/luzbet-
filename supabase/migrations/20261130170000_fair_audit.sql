-- «Аудит кассы»: агрегаты по всем игрокам без персональных данных.
-- Фактический возврат по играм против теоретического (по опубликованным правилам и симуляции tests/math),
-- коридор «везения» 95% и распределение чисел рулетки. Только чтение, только авторизованным игрокам.
create or replace function public.rpc_fair_audit() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me public.profiles;
begin
  me := private.caller();
  return jsonb_build_object(
    'generated_at', now(),
    'games', (select coalesce(jsonb_agg(g order by g->>'rounds' desc), '[]') from (
      select jsonb_build_object(
        'game', r.game_slug,
        'rounds', count(*),
        'players', count(distinct r.user_id),
        'bet', sum(r.bet_total),
        'payout', sum(r.payout),
        'wins', count(*) filter (where r.payout > r.bet_total),
        'losses', count(*) filter (where r.payout < r.bet_total),
        'best_mult', max(case when r.bet_total > 0 then round(r.payout::numeric / r.bet_total, 2) end),
        'sd', coalesce(stddev_samp(case when r.bet_total > 0 then r.payout::numeric / r.bet_total end), 0),
        'mean', avg(case when r.bet_total > 0 then r.payout::numeric / r.bet_total end)) g
      from public.casino_rounds r where r.status::text = 'finished' group by r.game_slug) x),
    'roulette', (select coalesce(jsonb_object_agg(n, c), '{}') from (
      select (r.state->>'number')::int n, count(*) c from public.casino_rounds r
      where r.game_slug = 'roulette' and r.status::text = 'finished' and r.state ? 'number' group by 1) y),
    'seeds', jsonb_build_object(
      'revealed', (select count(*) from public.fair_seeds where status = 'revealed'),
      'rounds_on_revealed', (select count(*) from public.casino_rounds r join public.fair_seeds s on s.id = r.seed_id where s.status = 'revealed')));
end $$;
revoke all on function public.rpc_fair_audit() from public, anon;
grant execute on function public.rpc_fair_audit() to authenticated;
