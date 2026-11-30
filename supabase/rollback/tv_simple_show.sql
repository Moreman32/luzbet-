-- Откат простого эфира к редакционному движку (данные не удаляются).
begin;
drop function if exists private.tv_broadcast_tick(timestamptz);
drop function if exists public.rpc_tv_broadcast_snapshot();
alter function private.tv_broadcast_tick_editorial(timestamptz) rename to tv_broadcast_tick;
alter function public.rpc_tv_broadcast_snapshot_editorial() rename to rpc_tv_broadcast_snapshot;
select cron.unschedule(jobid) from cron.job where jobname = 'luzbet-tv-show';
update public.tv_broadcast_channel set current = null, suspended = null where id;
commit;
