import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createDB } from './local-db.mjs';
import { q,value,player,actor,round,check,purchase,joke,quiz,challenge } from './fixtures.mjs';
let db;
before(async()=>{db=await createDB();}); after(async()=>{await db?.close();});
const times=async(n,fn)=>{for(let i=0;i<n;i++) await fn(i);};
const cases={
 mines_10: (u)=>round(db,u,{game:'mines',payout:100,state:{phase:'CASHED',revealed:Array.from({length:10},(_,i)=>i)}}),
 hl_10: (u)=>round(db,u,{game:'higher_lower',payout:100,state:{phase:'CASHED',wins:10}}),
 crash_x50: (u)=>round(db,u,{game:'crash',payout:500,state:{phase:'CASHED',cashout:50,crash:60}}),
 crash_paper: (u)=>times(10,()=>round(db,u,{game:'crash',payout:11,state:{phase:'CASHED',cashout:1.10,crash:3}})),
 dice_safe_fail: (u)=>round(db,u,{state:{chance:95,won:false,roll:9998}}),
 dice_2: (u)=>round(db,u,{payout:485,state:{chance:2,won:true,roll:1}}),
 plinko_both: (u)=>times(2,(i)=>round(db,u,{game:'plinko',state:{bucket:i*12}})),
 roulette_three: (u)=>times(3,(i)=>round(db,u,{game:'roulette',payout:20,state:{number:[1,2,0][i],lines:[]}})),
 roulette_17: (u)=>times(3,()=>round(db,u,{game:'roulette',payout:360,state:{number:17,lines:[{t:'straight',n:[17],win:360}]}})),
 bj_five: (u)=>round(db,u,{game:'blackjack',payout:20,state:{hands:[{cards:[1,2,3,4,0],result:'win',doubled:false}]}}),
 bj_three: (u)=>times(3,()=>round(db,u,{game:'blackjack',payout:25,state:{hands:[{cards:[0,12],result:'blackjack',doubled:false}]}})),
 horse_all: (u)=>times(8,(i)=>round(db,u,{game:'horse',payout:100,state:{winner:i,lines:[{h:i,win:100}]}})),
 horse_double: (u)=>round(db,u,{game:'horse',payout:100,state:{winner:0,lines:[{h:0,win:100},{h:1,win:0},{h:2,win:0},{h:3,win:0}]}}),
 streak_win_5: (u)=>times(5,()=>round(db,u,{payout:20})),
 streak_loss_10: (u)=>times(10,()=>round(db,u)),
 comeback: async(u)=>{await round(db,u,{bet:9950,time:'2026-11-02T08:00:00Z'});await round(db,u,{bet:10,payout:5000,time:'2026-11-02T09:00:00Z'});},
 marathon: (u)=>times(100,()=>round(db,u,{bet:1})),
 conveyor: (u)=>times(25,()=>round(db,u,{bet:1})),
 early_bird: (u)=>round(db,u,{time:'2026-11-02T04:30:00Z'}),
 lunch: (u)=>times(30,(i)=>round(db,u,{time:`2026-11-02T11:10:${String(i).padStart(2,'0')}Z`})),
 weekend: (u)=>times(2,(i)=>round(db,u,{time:`2026-11-0${7+i}T08:00:00Z`})),
 days_30: (u)=>times(30,(i)=>round(db,u,{time:new Date(Date.UTC(2026,0,i+1,8)).toISOString()})),
 wagered_100k: (u)=>times(10,()=>round(db,u,{bet:10000,payout:10000})),
 balance_50k: (u)=>q(db,"select private.post_tx($1,40000,'admin_adjustment','fixture-topup')",[u]),
 shop_first: (u)=>purchase(db,u),
 shop_set: (u)=>times(4,(i)=>purchase(db,u,['frame','badge','title','background'][i])),
 shop_mythic: (u)=>purchase(db,u,'frame',{mythic:true}),
 gift_3: async(u)=>{const v=await player(db);await actor(db,u);await times(3,()=>purchase(db,u,'frame',{recipient:v}));},
 ai_joke: (u)=>joke(db,u), ai_joke_5: (u)=>times(5,()=>joke(db,u)),
 quiz_3: (u)=>times(3,()=>quiz(db,u)), challenge_3: (u)=>times(3,()=>challenge(db,u)),
 eggs_10: async(u)=>{const ids=await q(db,"select id from public.egg_catalog where id not in ('archeologist','archeologist_half') order by sort limit 10");for(const {id} of ids) await q(db,'select private.egg_award($1,$2)',[u,id]);},
 ach_40: async(u)=>{
  // 39 already-issued awards, then a real first round: the meta must be awarded in that same check.
  await q(db,`insert into public.user_achievements(user_id,achievement_id,reward) select $1,id,reward from public.achievements
   where id not in ('ach_40','first_round') order by sort limit 39`,[u]);
  await round(db,u);
 },
 zero_balance:(u)=>round(db,u,{bet:10000}),
 bet_666:(u)=>round(db,u,{bet:666,payout:1332}),
 bet_1_x10:(u)=>times(10,()=>round(db,u,{bet:1})),
 loss_1337:(u)=>round(db,u,{bet:1337}),
 ny_last:(u)=>round(db,u,{time:'2026-12-31T21:59:59Z'}),
};
for(const [id,qualify] of Object.entries(cases)) test(`${id}: unmet → earned → no second ledger entry`,async()=>{
 await db.exec('begin');
 try {
  const u=await player(db);const initial=await check(db);
  assert.equal(initial.new.some(x=>x.id===id),false);
  const hidden=initial.list.find(x=>x.id===id);
  if(hidden.hidden){assert.equal(hidden.title,'???');assert.equal(hidden.icon,'🔒');assert.equal(hidden.goal,null);assert.equal(hidden.progress,null);assert.equal(hidden.description,'Секретная ачивка. Отдел кадров не комментирует.');}
  await qualify(u);
  const earned=await check(db);assert.ok(earned.new.some(x=>x.id===id),JSON.stringify(earned.new));
  assert.equal(earned.list.find(x=>x.id===id).earnedAt!==null,true);
  const n=await value(db,'select count(*) from public.wallet_transactions where user_id=$1',[u]);
  const balance=await value(db,'select balance from public.wallets where user_id=$1',[u]);
  assert.equal((await check(db)).new.length,0);
  assert.equal(await value(db,'select count(*) from public.wallet_transactions where user_id=$1',[u]),n);
  assert.equal(await value(db,'select balance from public.wallets where user_id=$1',[u]),balance);
  assert.equal(await value(db,"select count(*) from public.wallet_transactions where user_id=$1 and metadata->>'id'=$2",[u,id]),1);
 } finally {await db.exec('rollback');}
});
test('remaining expansion, 5 secret',async()=>{
 assert.equal(Object.keys(cases).length,39);assert.equal(await value(db,'select count(*) from public.achievements'),137);
 assert.equal(await value(db,'select count(*) from public.achievements where hidden'),5);
});
test('sequences reset on intervening rounds and time windows use Nicosia',async()=>{
 await db.exec('begin');try {const u=await player(db);
 await times(4,()=>round(db,u,{payout:20}));await round(db,u);await times(4,()=>round(db,u,{payout:20}));
 let st=await value(db,'select private.ach_state($1)',[u]);assert.equal(st.progress.streak_win_5,4);assert.equal(st.done.streak_win_5,false);
 await round(db,u,{time:'2026-11-09T08:00:00Z'}); // adjacent weeks do not form a weekend
 await round(db,u,{time:'2026-11-08T08:00:00Z'});
 st=await value(db,'select private.ach_state($1)',[u]);assert.equal(st.done.weekend,false);
 }finally{await db.exec('rollback');}
});
test('wallet and round guards remain enabled and enforce immutability',async()=>{
 await db.exec('begin');const u=await player(db);const id=await round(db,u);
 for(const sql of [`update public.wallets set balance=123 where user_id='${u}'`,`update public.casino_rounds set payout=500 where id='${id}'`,`update public.wallet_transactions set amount=5 where user_id='${u}'`]){
  await db.exec('savepoint guard');await assert.rejects(db.exec(sql));await db.exec('rollback to guard');
 }
 await db.exec('rollback');
});

test('game RPCs, RNG, round_public, ledger and guards keep identical definitions',()=>{
 assert.ok(db.awardsProtectedBefore.length>20);
 assert.deepEqual(db.awardsProtectedAfter,db.awardsProtectedBefore);
});
test('secret achievement reaches office feed with title and no condition; top counts secrets',async()=>{
 await db.exec('begin');try {const u=await player(db);await round(db,u,{bet:10000});await check(db);
 const feed=await value(db,'select private.tv_awards_feed()');const event=feed.find(e=>e.id===`ach:${u}:zero_balance`);
 assert.ok(event);assert.equal(event.title,'Обнулился');assert.equal(event.description,undefined);
 const top=await value(db,'select public.rpc_achievements_top()');assert.equal(top.players.find(p=>p.id===u).secrets,1);
 }finally{await db.exec('rollback');}
});

test('retirement refunds net losses once and excludes slots from awards and TV',async()=>{
 await db.exec('begin');
 try {
  const {readFile}=await import('node:fs/promises');
  const sql=await readFile('supabase/migrations/20261215124731_retire_businka.sql','utf8');
  const loser=await player(db),winner=await player(db);
  for(const payout of [0,14]) await round(db,loser,{game:'businka_slots',bet:10,payout,state:{spins:[]}});
  await round(db,winner,{game:'businka_slots',bet:10,payout:25,state:{spins:[]}});
  await db.exec(sql);
  await db.exec(sql);
  assert.equal(await value(db,"select balance from wallets where user_id=$1",[loser]),10000);
  assert.equal(await value(db,"select balance from wallets where user_id=$1",[winner]),10015);
  assert.equal(await value(db,"select count(*) from wallet_transactions where idempotency_key like 'retire-businka:%'"),1);
  assert.equal(await value(db,"select count(*) from public.egg_catalog where id like 'rare_slots%'"),0);
  assert.equal(await value(db,"select count(*) from public.achievements where id like 'slots_%'"),0);
  assert.equal(await value(db,"select has_function_privilege('authenticated','public.rpc_slots_spin(bigint,text)','execute')"),false);
  assert.equal(await value(db,"select status from game_definitions where slug='businka_slots'"),'disabled');
  const ctx=await value(db,'select public.svc_tv_breaking_context()');
  assert.ok(!JSON.stringify(ctx).includes('businka_slots'));
  await q(db,'insert into public.tv_office_viewers(user_id,enabled) values($1,true) on conflict(user_id) do update set enabled=true',[winner]);
  await q(db,'insert into public.tv_participant_consent(user_id,enabled) values($1,true) on conflict(user_id) do update set enabled=true',[winner]);
  await round(db,winner,{game:'dice'});
  const feed=JSON.stringify(await value(db,'select public.tv_office_replays($1)',[winner]));
  assert.ok(feed.includes('dice')&&!feed.includes('businka_slots'),feed);
  assert.equal((await value(db,'select private.ach_state($1)',[winner])).progress.all_games,1);
 } finally {await db.exec('rollback');}
});
