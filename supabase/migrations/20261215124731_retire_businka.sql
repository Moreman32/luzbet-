-- Keep immutable round, rule and wallet records for old statements and replay verification.
update public.game_definitions set status='disabled' where slug='businka_slots';
revoke execute on function public.rpc_slots_spin(bigint,text) from public,anon,authenticated;

-- Archive earned badges outside both live catalogues. Never reverse earned credits.
create table if not exists private.businka_award_archive(
 kind text, badge text, uid uuid, data jsonb not null, primary key(kind,badge,uid)
);
revoke all on private.businka_award_archive from public,anon,authenticated;
insert into private.businka_award_archive
 select 'achievement',achievement_id,user_id,to_jsonb(a) from public.user_achievements a
 where achievement_id in ('slots_free','slots_x100') on conflict do nothing;
insert into private.businka_award_archive
 select 'egg',egg_id,user_id,to_jsonb(e) from public.egg_finds e
 where egg_id in ('rare_slots','rare_slots_line') on conflict do nothing;
delete from public.user_achievements where achievement_id in ('slots_free','slots_x100');
delete from public.egg_finds where egg_id in ('rare_slots','rare_slots_line');
delete from public.achievements where id in ('slots_free','slots_x100');
delete from public.egg_catalog where id in ('rare_slots','rare_slots_line');
update public.achievements set goal=8,description='Сыграть во все 8 игр казино.' where id='all_games';

-- Patch only the selectors. Historical TV payloads still have their original decoder.
do $retire$
declare d text; change record;
begin
 for change in select * from (values
 ('private.perf_base(uuid,jsonb)', $$jsonb_object_keys(f->'games')$$, $$jsonb_object_keys((f->'games') - 'businka_slots')$$),
 ('private.perf_base(uuid,jsonb)', 'agg.games >= 9','agg.games >= 8'),
 ('public.tv_office_replays(uuid)', 'where r.game_slug=g.slug', $$where g.status='enabled' and r.game_slug=g.slug$$),
 ('public.svc_tv_breaking_context()', $$('higher_lower'),('businka_slots')$$, $$('higher_lower')$$),
 ('public.svc_tv_breaking_ingest(jsonb)', $$'higher_lower','businka_slots'$$, $$'higher_lower'$$)
 ) as patches(fn,old_part,new_part) loop
   d:=pg_get_functiondef(change.fn::regprocedure);
   if strpos(d,change.old_part)>0 then
     execute replace(d,change.old_part,change.new_part);
   elsif strpos(d,change.new_part)=0 then
     raise exception 'Unexpected function body: %',change.fn;
   end if;
 end loop;
end $retire$;
notify pgrst,'reload schema';

-- Aggregate across all completed spins first: winning rounds offset losing ones.
-- One stable ledger key per account, independent of the number of retries.
do $refund$
declare r record;
begin
 if exists(select from public.casino_rounds where game_slug='businka_slots' and status::text='active') then
   raise exception 'Unfinished rounds';
 end if;
 for r in
   select user_id,count(*) n,sum(bet_total) stakes,sum(payout) paid,
     (sum(bet_total)-sum(payout))::bigint loss
   from public.casino_rounds where game_slug='businka_slots' and status='finished'
   group by user_id having sum(bet_total)>sum(payout) order by user_id
 loop
   perform private.post_tx(r.user_id,r.loss,'refund','retire-businka:'||r.user_id,null,
      jsonb_build_object('kind','businka_retirement','game','businka_slots','rounds',r.n,
       'stakes',r.stakes,'payouts',r.paid,'reason','Возврат чистого проигрыша за Бусинку'));
 end loop;
end $refund$;
