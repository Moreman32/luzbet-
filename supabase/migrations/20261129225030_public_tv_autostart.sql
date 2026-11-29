-- Public viewers keep the existing free broadcast running without a device login.
alter table public.tv_broadcast_channel add column public_last_seen_at timestamptz;
do $$declare src text;begin
 src:=pg_get_functiondef('private.tv_broadcast_tick(timestamptz)'::regprocedure);
 if position('online:=exists' in src)=0 or position('iswork:=private.tv_broadcast_window' in src)=0 then raise exception 'broadcast_tick_contract_changed';end if;
 src:=replace(src,'online:=exists','online:=coalesce(c.public_last_seen_at>t-interval ''30 seconds'',false) or exists');
 src:=replace(src,'iswork:=private.tv_broadcast_window','iswork:=coalesce(c.public_last_seen_at>t-interval ''30 seconds'',false) or private.tv_broadcast_window');
 execute src;
end $$;
create or replace function public.rpc_tv_broadcast_snapshot() returns jsonb language plpgsql security definer set search_path='' as $$
declare v jsonb;f jsonb;script jsonb;begin
 perform private.tv_editorial_lock();
 -- Start immediately for the first public viewer, preserving subsequent segment timing.
 update public.tv_broadcast_channel set
 current=case when (public_last_seen_at is null or public_last_seen_at<now()-interval '30 seconds') and current->>'kind'='dashboard' then jsonb_set(current,'{ends_at}',to_jsonb(now())) else current end,
 public_last_seen_at=now() where id;
 v:=private.tv_broadcast_tick();f:=v->'current';
 if f is not null and f<>'null'::jsonb then
  if f->>'kind'='replay' then f:=jsonb_build_object('id',f->'id','kind','dashboard','started_at',f->'started_at','ends_at',f->'ends_at','duration',f->'duration');
  else
   select coalesce(jsonb_object_agg(key,value),'{}') into script from jsonb_each(coalesce(f->'script','{}')) where key in ('program','fiction','headline','body','ticker');
   select coalesce(jsonb_object_agg(key,value),'{}') into f from jsonb_each(f) where key in ('id','kind','duration','started_at','ends_at','intro_until','segment_started_at','resumed','page','page_offset','page_seconds');
   if script<>'{}'::jsonb then f:=f||jsonb_build_object('script',script);end if;
  end if;
 end if;
 return jsonb_build_object('server_time',v->'server_time','version',v->'version','control',v->'control','settings',v->'settings','current',f);
end $$;
revoke all on function public.rpc_tv_broadcast_snapshot() from public,anon,authenticated;
grant execute on function public.rpc_tv_broadcast_snapshot() to service_role;
