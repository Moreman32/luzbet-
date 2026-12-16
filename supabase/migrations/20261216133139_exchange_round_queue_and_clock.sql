set local lock_timeout='3s';
create trigger exchange_enqueue after insert or update of status on public.casino_rounds
 for each row when (new.status='finished') execute function private.exchange_enqueue();
select cron.schedule('luzbet-exchange','* * * * *','select private.exchange_pulse()');
