-- Новый тип операции: доход ведущего с продаж магазина. Отдельной миграцией (значение enum нельзя использовать в той же транзакции).
alter type public.wallet_tx_type add value if not exists 'shop_income';
