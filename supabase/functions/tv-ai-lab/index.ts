import {createClient} from 'npm:@supabase/supabase-js@2.116.0';
import {corsHeaders,json,readJson,env} from '../_shared/http.ts';
import {parseScript,validateScript,usageCost} from '../_shared/tv-ai-core.mjs';
import {configuration,endpointFor,invokeProvider} from '../_shared/tv-ai-providers.mjs';
const service=()=>createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
const getEnv=(name:string)=>Deno.env.get(name)||'';
async function work(experiment_id:string){
 const db=service();
 // At most 12 jobs, 20s per call, two lanes. No cron and no retry of dispatched requests.
 await Promise.all([0,1].map(async()=>{for(let i=0;i<6;i++){
 const {data:j,error}=await db.rpc('rpc_tv_ai_worker',{p_action:'claim',p:{experiment_id}});if(error||!j)return;
 let finish:any={id:j.id,lease_token:j.lease_token};
 try{
 const r=await invokeProvider(j.snapshot,getEnv);let script=null,checks;
 try{script=parseScript(r.text);checks=validateScript(script,j.snapshot);}catch{checks={valid:false,errors:['Провайдер вернул некорректный JSON']};}
 const mock=j.snapshot.model.provider==='mock';const known=mock||r.usage_known;
 finish={...finish,status:checks.valid?'succeeded':'invalid',script:checks.valid?script:null,checks,usage:r.usage,
 cost:r.actual_cost??(known?usageCost(j.snapshot.model,r.usage):j.max_cost),cost_status:r.actual_cost!==null&&r.actual_cost!==undefined?'provider_reported':known?'usage_estimate':'upper_bound',error:checks.valid?null:'Ответ не прошёл проверку сценария'};
 }catch(e){const err=e as Error&{uncertain?:boolean};const codes=['provider_timeout','provider_rate_limit','provider_error','provider_unconfigured','provider_auth','provider_unavailable','provider_request_rejected','provider_response_invalid','input_limit','endpoint_forbidden','endpoint_unconfigured'];
 finish={...finish,status:err.uncertain?'unknown':'failed',cost:0,cost_status:err.uncertain?'unknown':'not_billed',error:codes.includes(err.message)?err.message:'provider_configuration_error'};
 }
 const done=await db.rpc('rpc_tv_ai_worker',{p_action:'finish',p:finish});if(done.error)return;
 }}));
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders(req)});
 if(req.method!=='POST')return json(req,{error:'method_not_allowed'},405);
 const token=req.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];if(!token)return json(req,{error:'unauthorized'},401);
 const db=createClient(env('SUPABASE_URL'),env('SUPABASE_ANON_KEY'),{global:{headers:{Authorization:'Bearer '+token}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data,error}=await db.auth.getUser(token);if(error||!data.user)return json(req,{error:'unauthorized'},401);
 const who=await db.rpc('rpc_admin_whoami');if(who.error)return json(req,{error:who.error.message.includes('mfa_required')?'mfa_required':'forbidden'},403);
 const body=await readJson(req,100000);if(!body||typeof body.action!=='string'||!body.payload||typeof body.payload!=='object'||Array.isArray(body.payload))return json(req,{error:'invalid_payload'},400);
 const action=body.action,p:any=body.payload;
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
 if((action==='run'||action==='resume')&&result.data?.status==='running')EdgeRuntime.waitUntil(work(result.data.id));
 return json(req,result.data);
});
