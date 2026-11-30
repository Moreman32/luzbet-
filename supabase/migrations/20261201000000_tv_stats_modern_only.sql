-- Сезонный сброс 1 декабря 2026: статистика ТВ считает только раунды LuzBet 2.0.
-- Архив LuzBet 1.0 остаётся в legacy_20260925, но в «За всё время» больше не учитывается.
-- Сам сброс данных выполнен вручную; резервная копия — схема backup_20261201.
create or replace view private.tv_analytics_rounds as
  select r.finished_at as ts, r.game_slug::text as game, r.user_id::text as player,
         r.bet_total::numeric as wagered, r.payout::numeric as paid, 'modern'::text as source
  from public.casino_rounds r
  where r.status = 'finished'::public.round_status and r.finished_at is not null and r.finished_at <= now();
