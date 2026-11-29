import {createClient} from 'npm:@supabase/supabase-js@2.116.0';
import {corsHeaders,json,readJson,env} from '../_shared/http.ts';
import {validateScript} from '../_shared/tv-ai-core.mjs';
import {configuration,endpointFor,openRouterCatalog} from '../_shared/tv-ai-providers.mjs';
import {executeAIExperiment} from '../_shared/tv-ai-generation.ts';
const service=()=>createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
const getEnv=(name:string)=>Deno.env.get(name)||'';
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders(req)});
 if(req.method!=='POST')return json(req,{error:'method_not_allowed'},405);
 const token=req.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];if(!token)return json(req,{error:'unauthorized'},401);
 const db=createClient(env('SUPABASE_URL'),env('SUPABASE_ANON_KEY'),{global:{headers:{Authorization:'Bearer '+token}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data,error}=await db.auth.getUser(token);if(error||!data.user)return json(req,{error:'unauthorized'},401);
 const who=await db.rpc('rpc_admin_whoami');if(who.error)return json(req,{error:who.error.message.includes('mfa_required')?'mfa_required':'forbidden'},403);
 const body=await readJson(req,100000);if(!body||typeof body.action!=='string'||!body.payload||typeof body.payload!=='object'||Array.isArray(body.payload))return json(req,{error:'invalid_payload'},400);
 let action=body.action;const p:any=body.payload;
 if(action==='catalog'||action==='select_openrouter'){
 try{
 const models=await openRouterCatalog();
 if(action==='catalog')return json(req,{models,configured:!!getEnv('TV_AI_OPENROUTER_KEY')});
 const m=models.find((m:any)=>m.model_id===p.model_id);if(!m)return json(req,{error:'model_unavailable'},400);
 const listed=await db.rpc('rpc_tv_ai_lab',{p_action:'list',p:{}});if(listed.error)return json(req,{error:'forbidden'},403);
 const existing=listed.data.models.find((x:any)=>x.provider==='openrouter'&&x.model_id===m.model_id);
 Object.assign(p,m,{id:existing?.id,version:existing?.version,provider:'openrouter',endpoint_key:'openrouter',active:true,structured_json:true,input_limit:16000,output_limit:1000,temperature:null,top_p:null,timeout_ms:20000,retries:0,priority:1,price_date:new Date().toISOString().slice(0,10),price_source:'https://openrouter.ai/api/v1/models',token_parameter:'max_tokens'});action='save_model';
 }catch{return json(req,{error:'catalog_unavailable'},503);}
 }
 // Quotes must reserve against current tariffs, never a stale saved price ceiling.
 if(action==='quote'){
 const listed=await db.rpc('rpc_tv_ai_lab',{p_action:'list',p:{}});if(listed.error)return json(req,{error:'forbidden'},403);
 const selected=listed.data.models.filter((m:any)=>m.provider==='openrouter'&&Array.isArray(p.model_ids)&&p.model_ids.includes(m.id));
 if(selected.length)try{
 const catalog=await openRouterCatalog(fetch,Date.now(),true);
 for(const m of selected){const current=catalog.find((x:any)=>x.model_id===m.model_id);if(!current)return json(req,{error:'model_unavailable'},400);
 if(m.input_price!==current.input_price||m.output_price!==current.output_price||m.cached_price!==current.cached_price||m.price_date!==new Date().toISOString().slice(0,10)){
 const updated=await db.rpc('rpc_tv_ai_lab',{p_action:'save_model',p:{...m,...current,id:m.id,price_date:new Date().toISOString().slice(0,10)}});if(updated.error)return json(req,{error:'version_conflict'},400);
 }}
 }catch{return json(req,{error:'catalog_unavailable'},503);}
 }
 if(action==='save_model'){try{endpointFor(p,getEnv);}catch{return json(req,{error:'endpoint_forbidden'},400);}}
 if(action==='edit'){
 const s=await service().from('tv_ai_generation_jobs').select('snapshot').eq('id',p.id).single();if(s.error)return json(req,{error:'not_found'},404);
 const checks=validateScript(p.script,s.data.snapshot);if(!checks.valid)return json(req,{error:'invalid_script',checks},400);p.checks=checks;
 }
 if(action==='configuration'){
 const models=await db.rpc('rpc_tv_ai_lab',{p_action:'list',p:{}});if(models.error)return json(req,{error:'forbidden'},403);
 return json(req,{providers:models.data.models.map((m:any)=>({id:m.id,provider:m.provider,...configuration(m,getEnv)}))});
 }
 const result=await (action==='prompt_history'?db.rpc('rpc_tv_ai_prompt_history',{p}):action==='reconcile'?db.rpc('rpc_tv_ai_reconcile',{p}):db.rpc('rpc_tv_ai_lab',{p_action:action,p}));
 if(result.error){const codes=['forbidden','mfa_required','version_conflict','external_consent_required','personal_context_forbidden','personal_topic_forbidden','invalid_selection','too_many_cases','format_required','model_inactive','price_stale','prompt_required','invalid_topic','input_limit','request_budget','empty_experiment','quote_expired','budget_approval_required','daily_budget','monthly_budget','invalid_scores','no_script','invalid_script','preview_expired','unknown_action','reconcile_unavailable','billing_evidence_required'];const code=codes.find(c=>result.error.message.includes(c))||'invalid_record';return json(req,{error:code},['forbidden','mfa_required'].includes(code)?403:400);}
 if((action==='run'||action==='resume')&&result.data?.status==='running')EdgeRuntime.waitUntil(executeAIExperiment(service(),result.data.id));
 return json(req,result.data);
});
