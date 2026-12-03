-- LuzBet TV: «Ставка ведущего». Часть 5: включение после выкладки фронтенда.
-- Статистика ведущего считается с момента включения (тестовые раунды не в счёт).
update public.tv_host_state set enabled = true, season_from = now() where id;
