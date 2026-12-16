alter table private.exchange_members drop constraint exchange_members_slot_check,
 add check(slot>=0), alter column dealer drop not null;
create function private.exchange_join(p uuid) returns integer language plpgsql set search_path='' as $$
declare i integer;
begin
 if not exists(select from public.profiles pr join auth.users a on a.id=pr.id
    where pr.id=p and pr.status='active' and not pr.must_change_password
    and (a.banned_until is null or a.banned_until<now())
    and a.raw_app_meta_data->>'exchange_dealer' is distinct from 'true') then return null; end if;
 select slot into i from private.exchange_members where player=p;
 if found then return i; end if;
 perform pg_advisory_xact_lock(716420301);
 select slot into i from private.exchange_members where player=p;
 if not found then
   select coalesce(max(slot),-1)+1 into i from private.exchange_members;
   insert into private.exchange_members(slot,player) values(i,p);
 end if;
 return i;
end $$;
create function private.exchange_dealer(i integer) returns uuid language plpgsql set search_path='' as $$
declare d uuid;
begin
 select dealer into strict d from private.exchange_members where slot=i for update;
 if d is null then
   d:=gen_random_uuid();
   insert into auth.users(id,banned_until,raw_app_meta_data) values(d,'infinity','{"exchange_dealer":true}');
   perform public.svc_create_profile(null,d,'ex_'||left(replace(d::text,'-',''),16),'Биржа · стол '||(i+1),'player',0,null,false);
   update private.exchange_members set dealer=d where slot=i;
 end if;
 if not exists(select from auth.users a join public.profiles pr on pr.id=a.id
   where a.id=d and a.banned_until='infinity' and a.raw_app_meta_data->>'exchange_dealer'='true'
     and a.email is null and a.encrypted_password is null and pr.role='player' and pr.status='active')
 then raise exception 'invalid_dealer'; end if;
 return d;
end $$;
revoke all on function private.exchange_join(uuid),private.exchange_dealer(integer) from public,anon,authenticated;
