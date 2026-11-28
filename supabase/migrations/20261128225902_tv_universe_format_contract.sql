create function private.tv_universe_valid_format(d jsonb) returns boolean language plpgsql immutable set search_path='' as $$
begin
 return coalesce(d->>'program','news')=any(array['news','times','finance','science','weather','investigation','court','shopping','awards','sport','evening','breaking'])
 and coalesce(d->>'pose','desk')=any(array['desk','newspaper','analyst','coffee','reporter','shocked','laughing','weather','awards','detective','conspiracy','tired','calculator','bankruptcy','lawyer','scientist','emergency','interview','director','sports','commercial','professor','crisis','disappointed'])
 and coalesce(d->>'studio','news')=any(array['news','finance','accounting','laboratory','investigation','sports','evening','night','director','weather','awards','crisis','newspaper','breaking'])
 and coalesce((d->>'duration_seconds')::int,90) between 20 and 600
 and coalesce((d->>'weight')::int,1) between 0 and 1000
 and jsonb_typeof(coalesce(d->'examples','[]'))='array'
 and jsonb_typeof(coalesce(d->'allowed_topics','[]'))='array';
exception when others then return false;
end $$;
revoke all on function private.tv_universe_valid_format(jsonb) from public,anon,authenticated;
alter table public.tv_universe_nodes add constraint tv_universe_format_resources check(kind<>'format' or private.tv_universe_valid_format(data));
