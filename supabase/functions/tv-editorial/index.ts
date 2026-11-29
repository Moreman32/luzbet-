import {collectHumor} from '../_shared/tv-humor-collector.ts';
import {createClient} from 'npm:@supabase/supabase-js@2.116.0';
import {corsHeaders,json,readJson,env} from '../_shared/http.ts';
import {executeAIExperiment} from '../_shared/tv-ai-generation.ts';
import {routeModels} from '../_shared/tv-ai-core.mjs';
const service=()=>createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
async function executePlan(db:any,experiment:string,planId:string){
 try{
 await executeAIExperiment(db,experiment);
 const {data:result}=await db.rpc('rpc_tv_editorial_worker',{p_action:'ingest',p:{id:planId}});
 if(result?.allow_fallback){
 const fallback=await db.rpc('rpc_tv_editorial_worker',{p_action:'fallback_model',p:{id:planId}});
 if(!fallback.error&&fallback.data?.status==='running'){
 await executeAIExperiment(db,fallback.data.id);
 await db.rpc('rpc_tv_editorial_worker',{p_action:'ingest',p:{id:planId}});
 }
 }
 }catch{/* Leases/holds remain fenced; the next monitoring tick reconciles status. No secret logs. */}
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders(req)});
 if(req.method!=='POST')return json(req,{error:'method_not_allowed'},405);
 const body=await readJson(req,100000);
 if(!body||typeof body.action!=='string'||!body.payload||typeof body.payload!=='object'||Array.isArray(body.payload))return json(req,{error:'invalid_payload'},400);
 const db=service();let caller:any;const cronToken=req.headers.get('x-tv-editorial-worker');
 if(cronToken){
 const a=await db.rpc('rpc_tv_editorial_cron_auth',{p_token:cronToken});
 if(a.error||a.data!==true||!['tick','humor_collect'].includes(body.action))return json(req,{error:'forbidden'},403);
 }else{
 const token=req.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];if(!token)return json(req,{error:'unauthorized'},401);
 caller=createClient(env('SUPABASE_URL'),env('SUPABASE_ANON_KEY'),{global:{headers:{Authorization:'Bearer '+token}},auth:{persistSession:false,autoRefreshToken:false}});
 const user=await caller.auth.getUser(token);if(user.error||!user.data.user)return json(req,{error:'unauthorized'},401);
 const who=await caller.rpc('rpc_admin_whoami');if(who.error)return json(req,{error:who.error.message.includes('mfa_required')?'mfa_required':'forbidden'},403);
 }
 const p:any=body.payload,action=body.action;
 if(action==='humor_collect'){if(caller){const check=await caller.rpc('rpc_tv_humor',{p_action:'authorize_collect',p:{}});if(check.error)return json(req,{error:'forbidden'},403);}try{return json(req,await collectHumor(db,!!caller));}catch{return json(req,{error:'source_unavailable',kept_internal_topics:true},503);}}
 if(action.startsWith('humor_')){const result=await caller.rpc('rpc_tv_humor',{p_action:action.slice(6),p});if(result.error){const code=['forbidden','mfa_required','version_conflict','source_permission_required','rights_required','attribution_required','unsafe_idea','idea_not_approved','idea_not_available','idea_or_style_changed','style_unavailable','source_disabled','invalid_share','input_limit'].find(c=>result.error.message.includes(c))||'invalid_record';return json(req,{error:code},['forbidden','mfa_required'].includes(code)?403:400);}if(result.data?.status==='running'&&result.data?.plan_id)EdgeRuntime.waitUntil(executePlan(db,result.data.id,result.data.plan_id));return json(req,result.data);}
 if(action==='quote'&&caller&&!p.model_id){
 const s=await caller.rpc('rpc_tv_editorial',{p_action:'list',p:{}});
 const plan=s.data?.plans?.find((r:any)=>r.id===p.id);
 if(plan&&!plan.dry_run){const route=routeModels(s.data.models||[],s.data.ai_settings||{},{format_id:plan.format_id,category:plan.category});p.model_id=route.primary?.id;}
 }
 const result=action==='tick'?await db.rpc('rpc_tv_editorial_worker',{p_action:'tick',p:{}}):await caller.rpc('rpc_tv_editorial',{p_action:action,p});
 if(result.error){
 const known=['forbidden','mfa_required','version_conflict','disabled','outside_schedule','topic_unavailable','no_personal_consent','external_consent_required','external_export_disabled','model_unavailable','prompt_required','input_limit','quote_required','plan_unavailable','daily_budget','monthly_budget','request_budget','price_stale','owner_automation_approval_required','positive_lab_budget_required','broadcast_stage_disabled','invalid_script','invalid_review','arc_version_conflict','invalid_topic','topic_cycle','invalid_parent','unknown_billing_retry_forbidden','retry_unavailable','mock_requires_dry_run','event_lease_lost'];
 const code=known.find(c=>result.error.message.includes(c))||'invalid_record';return json(req,{error:code},['forbidden','mfa_required'].includes(code)?403:400);
 }
 if(action==='stats'&&caller){const m=await caller.rpc('rpc_tv_editorial_metrics',{p});if(!m.error)result.data.metrics=m.data;}
 if(result.data?.status==='running'&&result.data?.plan_id)EdgeRuntime.waitUntil(executePlan(db,result.data.id,result.data.plan_id));
 if(action==='tick'){
 const work=await db.rpc('rpc_tv_editorial_worker',{p_action:'ready_work',p:{}});
 for(const r of (work.data?.plans||[]).filter((r:any)=>r.id!==result.data?.plan_id).slice(0,1))EdgeRuntime.waitUntil(executePlan(db,r.experiment_id,r.id));
 }
 return json(req,result.data);
});
