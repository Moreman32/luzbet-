import { randomUUID } from 'node:crypto';
export const q = async (db, sql, args=[]) => (await db.query(sql,args)).rows;
export const value = async (db, sql, args=[]) => Object.values((await q(db,sql,args))[0])[0];
let serial=0;
export async function player(db, balance=10000) {
 const id=randomUUID(), name='fixture_'+(++serial);
 await q(db,'insert into auth.users(id) values($1)',[id]);
 await q(db,'select public.svc_create_profile(null,$1,$2,$2,\'player\',$3,null,false)',[id,name,balance]);
 await actor(db,id); return id;
}
export async function actor(db,id) { await q(db,"select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id,role:'authenticated',aal:'aal2'})]); }
export const check = (db) => value(db,'select public.rpc_achievements_check()');
export async function round(db,user, {game='dice',bet=10,payout=0,state={roll:5000,chance:50,won:false},time}={}) {
 const id=await value(db,'select x from (select gen_random_uuid() x from generate_series(1,100)) s where not private.egg_rare(x) limit 1');
 const seed=await value(db,'select id from public.fair_seeds where user_id=$1 and status=\'active\'',[user]);
 const rule=await value(db,'select id from public.game_rule_versions where game_slug=$1 and is_current',[game]);
 const nonce=++serial;
 time ||= new Date(Date.UTC(2026,10,2,8,Math.floor(nonce/60)%60,nonce%60)).toISOString();
 await q(db,`insert into public.casino_rounds(id,user_id,game_slug,rule_version_id,bet_total,seed_id,nonce,client_seed,server_seed_hash,idempotency_key,request_hash,request)
 values($1,$2,$3,$4,$5,$6,$7,'fixture',repeat('a',64),$8,'fixture','{}')`,[id,user,game,rule,bet,seed,nonce,'fixture:'+id]);
 await q(db,"select private.post_tx($1,-($2::bigint),'bet',$3,$4)",[user,bet,'bet:'+id,id]);
 if(payout>0) await q(db,"select private.post_tx($1,$2,'payout',$3,$4)",[user,payout,'payout:'+id,id]);
 await q(db,"update public.casino_rounds set status='finished',payout=$2,state=$3::jsonb,finished_at=$4 where id=$1",[id,payout,JSON.stringify(state),time]);
 return id;
}
export async function purchase(db,user,kind='frame', {mythic=false,recipient=user}={}) {
 const id='fixture-'+(++serial);
 await q(db,'insert into public.shop_items(id,kind,title,description,price,meta) values($1,$2,$1,\'fixture\',1,$3::jsonb)',[id,kind,JSON.stringify(mythic?{anim:'test'}:{})]);
 const tx=await value(db,"select (private.post_tx($1,-1,'shop',$2)).id",[user,'buy:'+id]);
 await q(db,'insert into public.shop_owned(user_id,item_id,price_paid,gift_from,tx_id) values($1,$2,1,$3,$4)',[recipient,id,recipient===user?null:user,tx]); return id;
}
export async function joke(db,user) {
 const tx=await value(db,"select (private.post_tx($1,-1,'shop',$2)).id",[user,randomUUID()]);
 await q(db,"insert into public.shop_orders(user_id,item_id,status,tx_id,aired_at) values($1,'svc-ai-joke','aired',$2,now())",[user,tx]);
}
export async function quiz(db,user) {
 const id=await value(db,`insert into public.tv_quizzes(question,options,correct,started_at,opens_at,closes_at,settled_at)
 values('fixture','["a","b","c","d"]',0,now()-interval '2 hours',now()-interval '1 hour',now()-interval '10 minutes',now()) returning id`);
 await q(db,'insert into public.tv_quiz_answers(quiz_id,user_id,choice,place,reward) values($1,$2,0,1,500)',[id,user]);
}
export async function challenge(db,user) {
 const template=await value(db,'select id from public.tv_challenge_templates limit 1');
 await q(db,`insert into public.tv_challenges(template_id,hour_start,ends_at,title,min_bet,reward,winner_id,won_at)
 values($1,$2,$2::timestamptz+interval '1 hour','fixture',1,500,$3,now())`,[template,new Date(Date.UTC(2020,0,1,++serial)).toISOString(),user]);
}
