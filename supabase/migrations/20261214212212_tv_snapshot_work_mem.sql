-- Keep TV aggregation sorts in memory without changing other requests.
-- work_mem is per operation and restored automatically on function exit.
-- Rollback: ALTER FUNCTION public.tv_stats_snapshot_v2() RESET work_mem;
ALTER FUNCTION public.tv_stats_snapshot_v2() SET work_mem TO '8MB';
