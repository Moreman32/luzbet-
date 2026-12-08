-- Commit this migration before applying the shop schema.
alter type public.wallet_tx_type add value if not exists 'shop';
