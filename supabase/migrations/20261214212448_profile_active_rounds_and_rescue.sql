-- Keep profile lookups independent of the player's completed game history.
-- Abort promptly if live writes prevent taking the index build lock.
SET LOCAL lock_timeout = '300ms';
SET LOCAL statement_timeout = '3s';

CREATE INDEX casino_rounds_active_user_game_idx
  ON public.casino_rounds (user_id, game_slug)
  WHERE status = 'active';

CREATE INDEX wallet_transactions_rescue_latest_idx
  ON public.wallet_transactions (user_id, created_at DESC)
  WHERE type = 'bonus' AND metadata ->> 'kind' = 'rescue';
