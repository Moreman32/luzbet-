// Explicit opt-in integration test for an isolated DB or the free mock provider.
// Usage: TV_AI_DB_TEST=1 DATABASE_URL=<private connection> node tests/ai-lab/concurrency.mjs
// Requires an existing pg installation. Never starts a provider, never logs credentials.
import assert from 'node:assert/strict';
if(process.env.TV_AI_DB_TEST!=='1')throw Error('Set TV_AI_DB_TEST=1 explicitly; uses only synthetic mock jobs.');
if(!process.env.DATABASE_URL)throw Error('DATABASE_URL required via environment, never command arguments.');
const {Client}=await import('pg');
const open=async()=>{const c=new Client({connectionString:process.env.DATABASE_URL});await c.connect();return c;};
const db=await open();let id;
try{
 await db.query('begin');
 await db.query("select set_config('request.jwt.claims',(select jsonb_build_object('sub',id,'aal','aal2','role','authenticated')::text from public.profiles where role='owner' and status='active' limit 1),true)");
 const {rows:[{q}]}=await db.query("select public.rpc_tv_ai_lab('quote',jsonb_build_object('request_key',gen_random_uuid(),'mode','models','model_ids',(select jsonb_build_array(id,id,id,id) from public.tv_ai_models where provider='mock' limit 1),'prompt_ids',(select jsonb_build_array(id) from public.tv_universe_nodes where slug='ai-lab-editor-v1'),'format_id',(select id from public.tv_universe_nodes where kind='format' and approval='approved' and status='active' and visibility='public_fiction' limit 1),'context_mode','none','topic','AUTOMATED SYNTHETIC CONCURRENCY: mock only')) q");
 id=q.id;assert.equal(Number(q.max_cost),0);await db.query("select public.rpc_tv_ai_lab('run',jsonb_build_object('id',$1::uuid,'approved_max',0))",[id]);await db.query('commit');
 const claimed=await Promise.all([0,1,2,3].map(async()=>{const c=await open();try{const {rows:[{j}]}=await c.query("select public.rpc_tv_ai_worker('claim',jsonb_build_object('experiment_id',$1::uuid)) j",[id]);return j?.id;}finally{await c.end();}}));
 assert.equal(claimed.filter(Boolean).length,2);assert.equal(new Set(claimed.filter(Boolean)).size,2);
 const {rows:[stats]}=await db.query("select count(*) filter(where status='running')::int running,count(*) filter(where status='queued')::int queued,sum(reserved) reserved from public.tv_ai_generation_jobs where experiment_id=$1",[id]);assert.equal(stats.running,2);assert.equal(stats.queued,2);assert.equal(Number(stats.reserved),0);
 console.log('PASS: four parallel claim attempts => two unique leases; budget remains zero; no provider calls.');
}finally{
 await db.query('rollback');if(id){await db.query('delete from public.tv_ai_audit where entity_id=$1',[id]);await db.query("delete from public.tv_ai_experiments where id=$1 and request->>'topic'='AUTOMATED SYNTHETIC CONCURRENCY: mock only'",[id]);}await db.end();
}
