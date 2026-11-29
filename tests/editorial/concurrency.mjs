// Opt-in SQL concurrency test. No Edge/API/provider calls and no existing rows are deleted.
import assert from 'node:assert/strict';
if(process.env.TV_EDITORIAL_DB_TEST!=='1'||!process.env.DATABASE_URL)throw Error('Explicit TV_EDITORIAL_DB_TEST=1 and a private test DATABASE_URL are required.');
const {Client}=await import('pg');
const open=async()=>{const c=new Client({connectionString:process.env.DATABASE_URL});await c.connect();return c;};
const request=crypto.randomUUID(),db=await open();let actor,plan;
try{
 actor=(await db.query("select id from public.profiles where role='owner' and status='active' limit 1")).rows[0]?.id;if(!actor)throw Error('Existing test owner required; this test creates no accounts.');
 const claimed=await Promise.all([0,1,2,3].map(async()=>{const c=await open();try{await c.query('begin');await c.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify({sub:actor,aal:'aal2'})]);const {rows:[{q}]}=await c.query("select public.rpc_tv_editorial('dry_run',jsonb_build_object('request_key',$1::uuid)) q",[request]);await c.query('commit');return q;}finally{await c.end();}}));
 plan=claimed[0].plan_id;assert.ok(plan);assert.equal(new Set(claimed.map(q=>q.plan_id)).size,1);assert.equal(new Set(claimed.map(q=>q.id)).size,1);assert.ok(claimed.every(q=>Number(q.max_cost)===0));
 const {rows:[counts]}=await db.query('select count(*)::int n from public.tv_ai_generation_jobs where experiment_id=$1',[claimed[0].id]);assert.equal(counts.n,1);
 console.log('PASS: four concurrent starts => one mock-only plan, one experiment, one job, zero reserved money.');
}finally{
 await db.query('rollback');if(plan){await db.query('begin');await db.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify({sub:actor,aal:'aal2'})]);await db.query("select public.rpc_tv_editorial('cancel',jsonb_build_object('id',$1::uuid))",[plan]);await db.query('commit');}await db.end();
}
