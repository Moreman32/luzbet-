import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import { createDB } from '../achievements/local-db.mjs';
import { q,value,player,actor,round,check } from '../achievements/fixtures.mjs';
let db;before(async()=>{db=await createDB();});after(async()=>{await db?.close();});
async function extra(event,data={}) {return value(db,'select public.rpc_egg_extra($1,$2::jsonb)',[event,JSON.stringify(data)]);}
async function visit(route='lobby'){return (await extra('visit',{route})).ticket;}
async function count(n,event,ticket,data={}){let r;for(let i=0;i<n;i++)r=await extra(event,{...data,ticket});return r;}
const cases={
 rollback:async()=>extra('typing',{ticket:await visit(),text:'rollback'}),
 explain:async()=>extra('typing',{ticket:await visit(),text:'explain'}),
 mysql_console:async()=>extra('console',{ticket:await visit(),text:'SHOW GRANTS;'}),
 balance_triple:async()=>count(3,'balance',await visit()),
 garland:async()=>extra('garland',{ticket:await visit(),total:14,indices:Array.from({length:14},(_,i)=>i)}),
 snow_toggle:async()=>count(10,'snow',await visit()),
 countdown:async()=>count(7,'countdown',await visit()),
 idle_10:async()=>{const ticket=await visit();assert.equal((await extra('idle',{ticket})).ok,false);await q(db,"update private.egg_visits set idle_since=clock_timestamp()-interval '601 seconds' where id=$1",[ticket]);return extra('idle',{ticket});},
 host_room:async()=>extra('host',{ticket:await visit('host')}),
 eggs_title:async()=>count(3,'eggs_title',await visit('eggs')),
 dice_42:async()=>{const ticket=await visit('dice');await extra('dice_hover',{ticket,chance:'42'});await q(db,"update private.egg_visits set data=jsonb_set(data,'{hover_at}',to_jsonb(clock_timestamp()-interval '4 seconds')) where id=$1",[ticket]);return extra('dice_hover',{ticket,chance:'42'});},
 history_ctrl_z:async()=>count(5,'history_ctrl_z',await visit('history')),
 tv_code:async()=>{await seedCode();return value(db,"select public.rpc_egg_tv_code('1234')");},
};
async function seedCode() {await db.exec(`insert into private.egg_inventory(day,reveal_at,expires_at,code_hash)
 values((now() at time zone 'Europe/Nicosia')::date,now()-interval '1 minute',now()+interval '1 hour',extensions.digest('1234','sha256'))
 on conflict(day) do update set reveal_at=excluded.reveal_at,expires_at=excluded.expires_at,code_hash=excluded.code_hash;`);}
for(const [id,qualify] of Object.entries(cases))test(`${id}: server evidence, wrong/repeat, no bypass`,async()=>{
 await db.exec('begin');try {
 const u=await player(db),ticket=await visit();
 const before=await value(db,'select balance from public.wallets where user_id=$1',[u]);
 assert.equal((await value(db,'select public.rpc_egg_found($1)',[id])).ok,false);
 assert.equal((await extra('console',{ticket,text:'wrong'})).ok,false);
 assert.equal((await extra(id,{ticket})).ok,false);
 assert.equal(await value(db,'select balance from public.wallets where user_id=$1',[u]),before);
 const r=await qualify();assert.equal(r.fresh,true,JSON.stringify(r));
 const bal=await value(db,'select balance from public.wallets where user_id=$1',[u]);
 assert.equal((await qualify()).fresh,false);
 assert.equal(await value(db,'select balance from public.wallets where user_id=$1',[u]),bal);
 assert.equal(await value(db,'select count(*) from public.egg_finds where user_id=$1 and egg_id=$2',[u,id]),1);
 }finally{await db.exec('rollback');}
});
const rares={
 rare_crash_two:{game:'crash',state:{crash:2,phase:'CRASHED'}},
 rare_dice_edge:{game:'dice',state:{roll:9999,chance:50,won:false}},
 rare_roulette_repeat:{game:'roulette',state:{number:17,lines:[]}},
 rare_hl_aces:{game:'higher_lower',state:{history:['S','H','D'].map(suit=>({rank:14,suit}))}},
};
for(const [id,fixture] of Object.entries(rares))test(`${id}: finished-state observer, no repeat award`,async()=>{
 await db.exec('begin');try {
  const u=await player(db);await round(db,u,{...fixture,state:{}});
  assert.equal(await value(db,'select count(*) from public.egg_finds where user_id=$1',[u]),0);
  let r;for(let i=0;i<(id==='rare_roulette_repeat'?3:1);i++) r=await round(db,u,fixture);
  assert.equal(await value(db,'select count(*) from public.egg_finds where user_id=$1 and egg_id=$2',[u,id]),1);
  const b=await value(db,'select balance from public.wallets where user_id=$1',[u]);
  await q(db,'select private.egg_observe(r) from public.casino_rounds r where id=$1',[r]);
  assert.equal(await value(db,'select balance from public.wallets where user_id=$1',[u]),b);
  assert.equal((await value(db,'select public.rpc_egg_found($1)',[id])).ok,false);
 }finally{await db.exec('rollback');}
});
test('dice lower edge and mixed slot line: real storage representation',async()=>{
 await db.exec('begin');try{const u=await player(db);await round(db,u,{state:{roll:0}});
 assert.equal(await value(db,"select count(*) from public.egg_finds where user_id=$1 and egg_id='rare_dice_edge'",[u]),1);
 await round(db,u,{game:'businka_slots',state:{spins:[{window:[1,3,4,4,3,1,1,3,4,4,1,3,3,4,1],lines:[[0,3,5,100]]}]}});
 assert.equal(await value(db,"select count(*) from public.egg_finds where user_id=$1 and egg_id='rare_slots_line'",[u]),0);
 }finally{await db.exec('rollback');}
});
test('route tickets expire; route checks, garland completeness, idle reset, hover cancellation',async()=>{
 await db.exec('begin');try{await player(db);let ticket=await visit('profile');
 assert.equal((await extra('countdown',{ticket})).ok,false);
 assert.equal((await extra('garland',{ticket,total:14,indices:Array(14).fill(0)})).ok,false);
 assert.equal((await extra('garland',{ticket,total:14,indices:Array.from({length:13},(_,i)=>i)})).ok,false);
 const old=ticket;ticket=await visit();assert.equal((await extra('typing',{ticket:old,text:'rollback'})).ok,false);
 await q(db,"update private.egg_visits set idle_since=now()-interval '601 seconds'");await extra('activity',{ticket});
 assert.equal((await extra('idle',{ticket})).ok,false);
 ticket=await visit('dice');await extra('dice_hover',{ticket,chance:'42'});await extra('dice_leave',{ticket});
 assert.equal((await extra('dice_hover',{ticket,chance:'42'})).fresh,undefined);
 assert.equal((await extra('dice_hover',{ticket,chance:'41'})).ok,false);
 await q(db,"update private.egg_visits set expires_at=now()-interval '1 second'");
 assert.equal((await extra('typing',{ticket,text:'explain'})).ok,false);
 }finally{await db.exec('rollback');}
});
test('tv_code rejects wrong, premature and expired codes; display is office-only',async()=>{
 await db.exec('begin');try{await player(db);await seedCode();
 assert.equal((await value(db,"select public.rpc_egg_tv_code('9999')")).ok,false);
 await db.exec("update private.egg_inventory set reveal_at=now()+interval '1 hour'");
 assert.equal((await value(db,"select public.rpc_egg_tv_code('1234')")).ok,false);
 await db.exec("update private.egg_inventory set reveal_at=now()-interval '1 hour',expires_at=now()-interval '1 second'");
 assert.equal((await value(db,"select public.rpc_egg_tv_code('1234')")).ok,false);
 const publicSettings=await value(db,`select private.shop_public_tv('{"egg_inventory":{"code":"1234"},"egg_feed":[{"id":"a","kind":"achievement","name":"SECRET","title":"Secret"},{"id":"b","kind":"egg","name":"SECRET"}],"egg_board":[],"quiz":null}')`);
 assert.equal('egg_inventory' in publicSettings,false);assert.equal(publicSettings.egg_feed.length,1);assert.equal('name' in publicSettings.egg_feed[0],false);
 await db.exec("delete from private.egg_inventory");
 const d='2026-12-10',code=await value(db,'select private.egg_inventory_code($1)',[d]);
 await value(db,'select private.egg_inventory_now($1)',[d+'T08:00:00Z']);
 const reveal=await value(db,"select reveal_at from private.egg_inventory where day=$1",[d]);
 const display=await value(db,'select private.egg_inventory_now($1)',[reveal]);assert.equal(display.code,code);
 assert.equal(await value(db,"select private.egg_inventory_now($1::timestamptz+interval '30 seconds')",[reveal]),null);
 assert.equal(await value(db,"select private.egg_inventory_now('2026-12-12T10:00:00Z')"),null);
 }finally{await db.exec('rollback');}
});
test('metas use catalogue N, ceil(N/2), final only on last other item; expansion still works',async()=>{
 await db.exec('begin');try{const u=await player(db);
 await db.exec("insert into public.egg_catalog(id,title,kind,reward,sort) values('future-secret','Future','egg',500,900)");
 const ids=await q(db,"select id from public.egg_catalog where id not in ('archeologist','archeologist_half') order by sort");
 for(let i=0;i<ids.length;i++){
  const r=await value(db,'select private.egg_award($1,$2)',[u,ids[i].id]);assert.equal(r.fresh,true);
  const half=await value(db,"select count(*) from public.egg_finds where user_id=$1 and egg_id='archeologist_half'",[u]);
  assert.equal(half,i+1>=Math.ceil((ids.length+2)/2)?1:0);
  const final=await value(db,"select count(*) from public.egg_finds where user_id=$1 and egg_id='archeologist'",[u]);assert.equal(final,i===ids.length-1?1:0);
 }
 assert.equal((await value(db,"select private.egg_award($1,'archeologist')",[u])).fresh,false);
 const hunt=await value(db,'select public.rpc_egg_hunt()');assert.equal(hunt.found,hunt.total);
 assert.equal(hunt.pool,hunt.earned);assert.equal(hunt.total,75);
 }finally{await db.exec('rollback');}
});
test('disabled and host: no awards, no top/rarity/feed entries; private functions inaccessible',async()=>{
 await db.exec('begin');try{
 const u=await player(db);await round(db,u);await check(db);await seedCode();
 const host=await player(db);await q(db,'insert into public.tv_host_state(id,user_id) values(true,$1) on conflict(id) do update set user_id=excluded.user_id',[host]);
 for(const who of [host,u]){
  if(who===u)await q(db,"update public.profiles set status='disabled' where id=$1",[u]);
  assert.equal((await value(db,"select private.egg_award($1,'rollback')",[who])).ok,false);
  await round(db,who,rares.rare_crash_two);
  assert.equal(await value(db,"select count(*) from public.egg_finds where user_id=$1 and egg_id='rare_crash_two'",[who]),0);
  await actor(db,who);
  if(who===host){assert.equal((await check(db)).ok,false);assert.equal((await extra('visit',{route:'lobby'})).ok,false);assert.equal((await value(db,"select public.rpc_egg_tv_code('1234')")).ok,false);}
  else { await db.exec('savepoint disabled'); await assert.rejects(check(db),/account_disabled/); await db.exec('rollback to disabled'); }
 }
 const active=await player(db);const top=await value(db,'select public.rpc_achievements_top()');assert.ok(top.players.every(p=>![u,host].includes(p.id)));
 const list=await value(db,'select private.ach_list($1,private.ach_state($1))',[active]);assert.ok(list.every(a=>a.players===top.players.length && a.owners===0));
 const feed=await value(db,'select private.tv_awards_feed()');assert.ok(feed.every(e=>!String(e.id).includes(u)&&!String(e.id).includes(host)));
 assert.equal(await value(db,"select has_function_privilege('authenticated','public.rpc_egg_extra(text,jsonb)','execute')"),true);
 for(const fn of ['private.egg_award(uuid,text,uuid)','private.egg_observe(public.casino_rounds)','private.egg_inventory_code(date)','private.ach_state(uuid)'])
  assert.equal(await value(db,"select has_function_privilege('authenticated',$1,'execute')",[fn]),false);
 }finally{await db.exec('rollback');}
});

test('nominal 74-item catalogue: half requires ceil(74/2)=37, no circular meta',async()=>{
 await db.exec('begin');try {const u=await player(db);const ids=await q(db,"select id from public.egg_catalog where id not in ('archeologist','archeologist_half') order by sort");
 assert.equal(ids.length,72);
 for(const row of ids.slice(0,36))await q(db,'select private.egg_award($1,$2)',[u,row.id]);
 assert.equal(await value(db,"select count(*) from public.egg_finds where user_id=$1 and egg_id='archeologist_half'",[u]),0);
 await q(db,'select private.egg_award($1,$2)',[u,ids[36].id]);
 assert.equal(await value(db,"select count(*) from public.egg_finds where user_id=$1 and egg_id='archeologist_half'",[u]),1);
 assert.equal((await value(db,"select private.egg_award($1,'archeologist')",[u])).ok,false);
 }finally{await db.exec('rollback');}
});
test('all remaining new egg IDs and both metas reject host and disabled profiles centrally',async()=>{
 await db.exec('begin');try{const u=await player(db);const ids=[...Object.keys(cases),...Object.keys(rares),'archeologist','archeologist_half'];
 for(const status of ['host','disabled']){
  if(status==='host')await q(db,'insert into public.tv_host_state(id,user_id) values(true,$1) on conflict(id) do update set user_id=excluded.user_id',[u]);
  else {await db.exec('delete from public.tv_host_state');await q(db,"update public.profiles set status='disabled' where id=$1",[u]);}
  for(const id of ids)assert.equal((await value(db,'select private.egg_award($1,$2)',[u,id])).ok,false,id);
 }
 assert.equal(await value(db,'select count(*) from public.egg_finds where user_id=$1',[u]),0);
 }finally{await db.exec('rollback');}
});

test('latest brief: three aces qualify, two do not',async()=>{
 await db.exec('begin');try{const u=await player(db);
 await round(db,u,{game:'higher_lower',state:{history:[{rank:14,suit:'S'},{rank:3,suit:'D'},{rank:14,suit:'C'}]}});
 assert.equal(await value(db,"select count(*) from public.egg_finds where user_id=$1 and egg_id='rare_hl_aces'",[u]),0);
 await round(db,u,{game:'higher_lower',state:{history:[{rank:14,suit:'H'},{rank:2,suit:'D'},{rank:14,suit:'D'},{rank:4,suit:'S'},{rank:14,suit:'C'}]}});
 assert.equal(await value(db,"select count(*) from public.egg_finds where user_id=$1 and egg_id='rare_hl_aces'",[u]),1);
 assert.equal(await value(db,"select title from public.egg_catalog where id='rare_hl_aces'"),'Три туза');
 }finally{await db.exec('rollback');}
});
test('ten site vaults check the page, ticket, answer and one-time bonus without playing',async()=>{
 const u=await player(db);
 const solve=(ticket,id,code)=>value(db,'select public.rpc_site_vault($1,$2,$3)',[ticket,id,code]);
 for(const [route,id,answer] of [
 ['lobby','dial','LLR'],['lobby','pager','43556'],['office','stamp','312'],['office','legal','231'],
 ['rating','podium','231'],['profile','badge','3214'],['history','tape','213'],['fairness','mirror','7604'],
 ['eggs','nest','3142'],['eggs','signal','...---...']]){
  const old=await visit('host');
  assert.equal((await solve(old,id,answer)).ok,false);
  const ticket=await visit(route);
  assert.equal((await solve(old,id,answer)).ok,false);
  assert.equal((await solve(ticket,id,'?')).solved,false);
  assert.equal((await solve(ticket,id,answer)).fresh,true);
  assert.equal((await solve(ticket,id,answer)).fresh,false);
 }
 assert.equal(await value(db,'select balance from wallets where user_id=$1',[u]),12000);
 assert.equal(await value(db,'select count(*) from casino_rounds where user_id=$1',[u]),0);
});
test('Night Shift needs all ten clues before final, fragments survive route changes and are private',async()=>{
 const u=await player(db);
 const solve=(ticket,id,code)=>value(db,'select public.rpc_night_shift($1,$2,$3)',[ticket,id,code]);
 const start=await visit('eggs');
 assert.ok((await solve(start,'air','ТАЙНЫЙЭФИР')).locked);
 const parts={};
 for(const [route,id,answer] of [
  ['rating','horse','18349276'],['history','train','4231'],['lobby','power','110101001'],
  ['profile','bits','7316'],['fairness','grid','СЛЕД'],['office','safe','5072'],
  ['office','maze','RDDRURDD'],['history','tower','13123213212313'],['lobby','fax','0111010001101011000101110'],['profile','clock','0240']]){
  const t=await visit(route);
  assert.equal((await solve(start,id,answer)).ok,false);
  assert.equal((await solve(t,id,'-')).solved,false);
  const r=await solve(t,id,answer);
  assert.ok(r.fresh);
  parts['night_'+id]=r.letter;
  assert.equal((await solve(t,id,answer)).fresh,false);
 }
 const t=await visit('eggs');
 assert.deepEqual((await solve(t,'notes','')).notes,parts);
 const word=Object.values(parts).join('');
 assert.equal(word,'ТАЙНЫЙЭФИР');
 assert.ok((await solve(t,'air',word)).fresh);
 assert.equal((await solve(t,'air',word)).fresh,false);
 assert.equal(await value(db,'select balance from wallets where user_id=$1',[u]),14000);
 await player(db);
 assert.deepEqual((await solve(await visit('eggs'),'notes','')).notes,{});
});
