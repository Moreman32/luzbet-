import {createClient} from 'npm:@supabase/supabase-js@2.116.0';
import {corsHeaders,json,readJson,env} from '../_shared/http.ts';
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders(req)});
 if(req.method!=='POST')return json(req,{error:'method_not_allowed'},405);
 const token=req.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
 if(!token)return json(req,{error:'unauthorized'},401);
 // The caller's JWT, never service_role. SQL enforces existing active staff role and MFA.
 const db=createClient(env('SUPABASE_URL'),env('SUPABASE_ANON_KEY'),{global:{headers:{Authorization:'Bearer '+token}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data,error}=await db.auth.getUser(token);
 if(error||!data.user)return json(req,{error:'unauthorized'},401);
 const body=await readJson(req,120000);
 if(!body||typeof body.action!=='string'||!body.payload||typeof body.payload!=='object'||Array.isArray(body.payload))return json(req,{error:'invalid_payload'},400);
 const result=await db.rpc('rpc_tv_universe',{p_action:body.action,p:body.payload});
 if(result.error){
  const msg=result.error.message;
  const known=['permission_source_required','fiction_required','invalid_team_role','mfa_required','forbidden','account_disabled','not_authenticated','version_conflict','duplicate_employee','invalid_program','editorial_restriction','personal_public_forbidden','duplicate_jokes_in_story','invalid_weights','invalid_category','context_budget_too_small','edit_lead_pm_on_team'];
  const code=known.find(c=>msg.includes(c))||'invalid_record';
  return json(req,{error:code},['mfa_required','forbidden','account_disabled','not_authenticated'].includes(code)?403:400);
 }
 return json(req,result.data);
});
