import {buildMessages,mockScript} from './tv-ai-core.mjs';
export const ENDPOINTS=Object.freeze({openai:'https://api.openai.com/v1/chat/completions',deepseek:'https://api.deepseek.com/chat/completions',gemini:'https://generativelanguage.googleapis.com/v1beta/models/',anthropic:'https://api.anthropic.com/v1/messages',openrouter:'https://openrouter.ai/api/v1/chat/completions'});
export const SECRET_NAMES=Object.freeze({openai:'TV_AI_OPENAI_KEY',deepseek:'TV_AI_DEEPSEEK_KEY',gemini:'TV_AI_GEMINI_KEY',anthropic:'TV_AI_ANTHROPIC_KEY',openrouter:'TV_AI_OPENROUTER_KEY',compatible:'TV_AI_COMPATIBLE_KEY',local:'TV_AI_LOCAL_KEY'});
export function endpointFor(model,getEnv){
 if(model.provider==='mock'){if(model.endpoint_key!=='mock')throw Error('endpoint_forbidden');return null;}
 if(ENDPOINTS[model.provider]){if(model.endpoint_key!==model.provider)throw Error('endpoint_forbidden');return ENDPOINTS[model.provider];}
 if(!['compatible','local'].includes(model.provider))throw Error('provider_unknown');
 // Infrastructure owner supplies a complete exact endpoint. Browser config never supplies URLs.
 if(model.endpoint_key!==model.provider)throw Error('endpoint_forbidden');
 const raw=getEnv(model.provider==='local'?'TV_AI_LOCAL_ENDPOINT':'TV_AI_COMPATIBLE_ENDPOINT');
 if(!raw)throw Error('endpoint_unconfigured');const u=new URL(raw);
 if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.port||/^([\d.]+|localhost|.*\.local|.*\.internal|.*\.localhost)$/i.test(u.hostname)||u.hostname.includes(':'))throw Error('endpoint_forbidden');
 return u.href;
}
export function configuration(model,getEnv){try{endpointFor(model,getEnv);return {configured:model.provider==='mock'||!!getEnv(SECRET_NAMES[model.provider]),endpoint_configured:true};}catch{return {configured:false,endpoint_configured:false}}}
function fail(code,uncertain=false){const e=Error(code);e.uncertain=uncertain;return e;}
async function providerFailure(response,key){
 const status=response.status;let payload={};
 try{const reader=response.body?.getReader();let text='',size=0;const decoder=new TextDecoder();if(reader)for(;;){const r=await reader.read();if(r.done)break;size+=r.value.length;if(size>8192){await reader.cancel();break}text+=decoder.decode(r.value,{stream:true});}payload=JSON.parse(text);}catch{/* Never retain raw bodies or headers. */}
 const detail=payload.error||{};let message=typeof detail.message==='string'?detail.message:'';
 try{const raw=JSON.parse(detail.metadata?.raw||'null');const nested=raw?.error?.message;if(typeof nested==='string')message+=': '+nested;}catch{}
 // Exact active key plus common credential forms; nothing from request headers is retained.
 message=message.split(key).join('[redacted]').replace(/Bearer\s+[^\s"']+|(?:sk-|sb_secret_|AIza)[a-zA-Z0-9_-]+/gi,'[redacted]').replace(/((?:api[_-]?key|authorization|token|secret)\s*[=:]\s*)[^\s,;]+/gi,'$1[redacted]').replace(/https?:\/\/\S+/gi,'[url]').replace(/[<>\x00-\x1f]/g,' ').slice(0,400);
 const code=status===429?'provider_rate_limit':status===401||status===403?'provider_auth':status===402?'provider_balance':status===404?'provider_route_unavailable':status>=500?'provider_unavailable':'provider_request_rejected';
 const error=fail(code,status>=500);error.provider_details={http_status:status,code:typeof detail.code==='number'?detail.code:null,message};return error;
}
export async function invokeProvider(snapshot,getEnv,fetcher=fetch){
 const model=snapshot.model;const endpoint=endpointFor(model,getEnv);const scenario=snapshot.mock_scenario||'success';
 if(model.provider==='mock'){
 if(scenario==='timeout')throw fail('provider_timeout',true);if(scenario==='rate_limit')throw fail('provider_rate_limit');if(scenario==='error')throw fail('provider_error');
 return {text:scenario==='invalid_json'?'{invalid':JSON.stringify(snapshot.mock_script||mockScript(snapshot)),usage:{input_tokens:420,output_tokens:180,cached_tokens:40,reasoning_tokens:0},actual_cost:0};
 }
 const key=getEnv(SECRET_NAMES[model.provider]);if(!key)throw fail('provider_unconfigured');
 const {system,user}=buildMessages(snapshot);let url=endpoint,headers={'Content-Type':'application/json'},body;
 const optional={...(model.temperature!==null?{temperature:Number(model.temperature)}:{}),...(model.top_p!==null?{top_p:Number(model.top_p)}:{})};
 if(model.provider==='gemini'){
 if(!/^[a-zA-Z0-9._-]+$/.test(model.model_id))throw fail('invalid_model_id');url+=encodeURIComponent(model.model_id)+':generateContent';headers['x-goog-api-key']=key;
 body={systemInstruction:{parts:[{text:system}]},contents:[{role:'user',parts:[{text:user}]}],generationConfig:{maxOutputTokens:model.output_limit,...(optional.temperature!==undefined?{temperature:optional.temperature}:{}),...(optional.top_p!==undefined?{topP:optional.top_p}:{}),...(model.structured_json?{responseMimeType:'application/json'}:{})}};
 }else if(model.provider==='anthropic'){
 headers['x-api-key']=key;headers['anthropic-version']='2023-06-01';body={model:model.model_id,system,messages:[{role:'user',content:user}],max_tokens:model.output_limit,...optional};
 }else{
 headers.Authorization='Bearer '+key;body={model:model.model_id,messages:[{role:'system',content:system},{role:'user',content:user}],[model.token_parameter||'max_tokens']:model.output_limit,...optional,...(model.structured_json?{response_format:{type:'json_object'}}:{})};
 }
 if(model.provider==='openrouter')Object.assign(body,{provider:{sort:'price',allow_fallbacks:false,require_parameters:true,max_price:{prompt:Number(model.input_price),completion:Number(model.output_price),request:0}},reasoning:{enabled:false}});
 if(new TextEncoder().encode(JSON.stringify(body)).length>model.input_limit)throw fail('input_limit');
 let response;try{response=await fetcher(url,{method:'POST',headers,body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(model.timeout_ms)});}catch{throw fail('provider_timeout',true);}
 if(!response.ok)throw await providerFailure(response,key);
 let data;try{
 const reader=response.body.getReader();let size=0,chunks=[];for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>250000){await reader.cancel();throw Error('too_large')}chunks.push(value)}
 const bytes=new Uint8Array(size);let off=0;for(const c of chunks){bytes.set(c,off);off+=c.length}data=JSON.parse(new TextDecoder().decode(bytes));
 }catch{throw fail('provider_response_invalid',true);}
 let text,u=data.usage||{},usage;
 if(model.provider==='gemini'){
 text=(data.candidates?.[0]?.content?.parts||[]).filter(x=>!x.thought).map(x=>x.text||'').join('');u=data.usageMetadata||{};
 usage={input_tokens:u.promptTokenCount,output_tokens:(u.candidatesTokenCount||0)+(u.thoughtsTokenCount||0),cached_tokens:u.cachedContentTokenCount||0,reasoning_tokens:u.thoughtsTokenCount||0};
 }else if(model.provider==='anthropic'){
 text=(data.content||[]).filter(x=>x.type==='text').map(x=>x.text).join('');
 usage={input_tokens:(u.input_tokens||0)+(u.cache_read_input_tokens||0)+(u.cache_creation_input_tokens||0),output_tokens:u.output_tokens,cached_tokens:u.cache_read_input_tokens||0,reasoning_tokens:0};
 }else{
 text=data.choices?.[0]?.message?.content;usage={input_tokens:u.prompt_tokens,output_tokens:u.completion_tokens,cached_tokens:u.prompt_tokens_details?.cached_tokens??u.prompt_cache_hit_tokens??0,reasoning_tokens:u.completion_tokens_details?.reasoning_tokens||0};
 }
 const known=Number.isFinite(usage.input_tokens)&&Number.isFinite(usage.output_tokens);
 return {text:typeof text==='string'?text:'',usage,usage_known:known,actual_cost:model.provider==='openrouter'&&Number.isFinite(u.cost)?u.cost:null};
}

// Public metadata only. Coalesce concurrent loads; never call a completion endpoint here.
let catalogCache=null,catalogLoading=null;
export async function openRouterCatalog(fetcher=fetch,now=Date.now(),refresh=false){
 if(!refresh&&catalogCache&&now-catalogCache.loaded<6*3600000)return catalogCache.models;
 if(catalogLoading)return catalogLoading;
 catalogLoading=(async()=>{
 const r=await fetcher('https://openrouter.ai/api/v1/models',{signal:AbortSignal.timeout(10000),redirect:'error'});if(!r.ok)throw Error('catalog_unavailable');
 const data=await r.json();if(!Array.isArray(data.data))throw Error('catalog_unavailable');
 const models=data.data.filter(m=>m.architecture?.input_modalities?.includes('text')&&m.architecture?.output_modalities?.includes('text')&&m.supported_parameters?.includes('response_format')&&Number(m.pricing?.prompt)>0&&Number(m.pricing?.completion)>0&&Number(m.pricing?.request||0)===0&&m.context_length>=16000).map(m=>({name:String(m.name).slice(0,120),model_id:m.id,input_price:Number(m.pricing.prompt)*1e6,output_price:Number(m.pricing.completion)*1e6,cached_price:Number(m.pricing.input_cache_read??m.pricing.prompt)*1e6})).filter(m=>[m.input_price,m.output_price,m.cached_price].every(n=>Number.isFinite(n)&&n>=0)).sort((a,b)=>(a.input_price+a.output_price)-(b.input_price+b.output_price));
 if(!models.length)throw Error('catalog_unavailable');catalogCache={loaded:now,models};return models;
 })();try{return await catalogLoading;}finally{catalogLoading=null;}
}
