import {createClient} from 'npm:@supabase/supabase-js@2.116.0';
import {corsHeaders,json,readJson,env} from '../_shared/http.ts';
const hits=new Map<string,{at:number,n:number}>();
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders(req)});
 if(req.method!=='POST')return json(req,{error:'method_not_allowed'},405);
 const ip=(req.headers.get('x-forwarded-for')||'unknown').split(',')[0].slice(0,64),now=Date.now();
 let hit=hits.get(ip);if(!hit||now-hit.at>60000){hit={at:now,n:0};hits.set(ip,hit)}
 if(++hit.n>120)return json(req,{error:'rate_limited'},429);if(hits.size>10000)hits.clear();
 const b=await readJson(req,16000);if(!b||typeof b.action!=='string'||!b.payload||typeof b.payload!=='object'||Array.isArray(b.payload))return json(req,{error:'invalid_payload'},400);
 const token=req.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
 const svc=createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
 let result;
 if(b.action==='snapshot')result=await svc.rpc('rpc_tv_broadcast_snapshot');
 else if(['heartbeat','stats','replays'].includes(b.action)){
 if(!token||!/^[a-f0-9]{64}$/.test(token))return json(req,{error:'device_forbidden'},401);
 result=await svc.rpc('rpc_tv_broadcast_device',{p_token:token,p_action:b.action,p:b.payload});
 }else{
 if(!token)return json(req,{error:'unauthorized'},401);
 const caller=createClient(env('SUPABASE_URL'),env('SUPABASE_ANON_KEY'),{global:{headers:{Authorization:'Bearer '+token}},auth:{persistSession:false,autoRefreshToken:false}});
 const auth=await caller.auth.getUser(token);if(auth.error||!auth.data.user)return json(req,{error:'unauthorized'},401);
 result=b.action==='connect'?await caller.rpc('rpc_tv_broadcast_connect',{p_installation:(b.payload as any).installation_id,p_token:(b.payload as any).device_token||null}):await caller.rpc('rpc_tv_broadcast',{p_action:b.action,p:b.payload});
 }
 if(result.error){const code=['device_revoked','office_forbidden','not_authenticated','device_limit','free_mode_required','frame_unavailable','device_forbidden','version_conflict','mfa_required','forbidden','invalid_settings','invalid_extension','request_key_required','unknown_command'].find(x=>result.error.message.includes(x))||'broadcast_unavailable';return json(req,{error:code},['device_revoked','office_forbidden','not_authenticated','device_forbidden','mfa_required','forbidden'].includes(code)?403:['version_conflict','frame_unavailable'].includes(code)?409:503)}
 return json(req,result.data);
});
