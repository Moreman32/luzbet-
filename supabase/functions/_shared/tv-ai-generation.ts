import {qualityReport} from './tv-humor-core.mjs';
import {parseScript,assembleScriptBody,validateScript,usageCost} from './tv-ai-core.mjs';
import {invokeProvider} from './tv-ai-providers.mjs';
const getEnv=(name:string)=>Deno.env.get(name)||'';
export async function executeAIExperiment(db:any,experiment_id:string){
 // At most 12 jobs, 20s per call, two lanes. No cron and no retry of dispatched requests.
 await Promise.all([0,1].map(async()=>{for(let i=0;i<6;i++){
 const {data:j,error}=await db.rpc('rpc_tv_ai_worker',{p_action:'claim',p:{experiment_id}});if(error||!j)return;
 let finish:any={id:j.id,lease_token:j.lease_token};
 try{
 const gate=await db.rpc('rpc_tv_editorial_dispatch_guard',{p:{id:j.id}});if(gate.error||gate.data!==true)throw Error('editorial_stopped');
 const r=await invokeProvider(j.snapshot,getEnv);let script=null,checks;
 try{script=assembleScriptBody(parseScript(r.text));checks=validateScript(script,j.snapshot);if(j.snapshot.editorial_humor?.version===2){const quality=qualityReport(script,{reference:j.snapshot.quality_reference||''});checks={...checks,valid:checks.valid&&quality.valid,humor_quality:quality};}}catch{checks={valid:false,errors:['Провайдер вернул некорректный JSON']};}
 if(!checks.valid)checks={...checks,rejected_response:String(r.text||'').slice(0,20000),response_truncated:String(r.text||'').length>20000};
 const mock=j.snapshot.model.provider==='mock';const known=mock||r.usage_known;
 finish={...finish,status:checks.valid?'succeeded':'invalid',script:checks.valid?script:null,checks,usage:r.usage,
 cost:r.actual_cost??(known?usageCost(j.snapshot.model,r.usage):j.max_cost),cost_status:r.actual_cost!==null&&r.actual_cost!==undefined?'provider_reported':known?'usage_estimate':'upper_bound',error:checks.valid?null:'Ответ не прошёл проверку сценария'};
 }catch(e){const err=e as Error&{uncertain?:boolean;provider_details?:unknown};const codes=['editorial_stopped','provider_timeout','provider_rate_limit','provider_error','provider_unconfigured','provider_auth','provider_unavailable','provider_request_rejected','provider_balance','provider_route_unavailable','provider_response_invalid','input_limit','endpoint_forbidden','endpoint_unconfigured'];
 finish={...finish,checks:err.provider_details?{provider:err.provider_details}:{},status:err.uncertain?'unknown':'failed',cost:0,cost_status:err.uncertain?'unknown':'not_billed',error:codes.includes(err.message)?err.message:'provider_configuration_error'};
 }
 const done=await db.rpc('rpc_tv_ai_worker',{p_action:'finish',p:finish});if(done.error)return;
 }}));
}
