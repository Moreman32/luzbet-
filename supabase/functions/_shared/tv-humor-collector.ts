import {collectHN} from './tv-humor-core.mjs';
// Same editorial worker, no provider dispatch, no user/employee context in network requests.
export async function collectHumor(db:any,force=false){
 const claimed=await db.rpc('rpc_tv_humor_worker',{p_action:'claim',p:{force}});if(claimed.error)throw Error('source_claim_failed');if(!claimed.data?.id)return claimed.data||{skipped:'not_due'};
 const claim=claimed.data;
 try{const result=await collectHN(claim);const finish=await db.rpc('rpc_tv_humor_worker',{p_action:'finish',p:{id:claim.id,token:claim.token,...result}});if(finish.error)throw Error('source_finish_failed');return finish.data}
 catch(e){const message=e instanceof Error?e.message:'';const code=['source_rate_limit','source_http_error','source_too_large','source_invalid','source_not_supported','source_empty'].includes(message)?message:'source_unavailable';await db.rpc('rpc_tv_humor_worker',{p_action:'fail',p:{id:claim.id,token:claim.token,error:code}});return {error:code,kept_internal_topics:true}}
}
