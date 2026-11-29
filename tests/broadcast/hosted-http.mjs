// Read-only HTTP probes; sends no real user credentials and cannot start an episode.
import assert from 'node:assert/strict';import {readFile,writeFile} from 'node:fs/promises';
const {SUPABASE_URL:url,SUPABASE_KEY:key}=await import('../../assets/js/config.js');
const endpoint=url+'/functions/v1/tv-broadcast',results=[];
for(const [name,action,token,wanted] of [['public snapshot','snapshot',null,200],['anonymous admin','list',null,401],['forged JWT','list','fake.jwt.value',401],['anonymous connect','connect',null,401],['forged connect','connect','fake.jwt.value',401],['anonymous heartbeat','heartbeat',null,401],['forged device','heartbeat','f'.repeat(64),403]]){
 const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',apikey:key,...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({action,payload:{}})});const body=await r.json();assert.equal(r.status,wanted,name);if(name==='public snapshot'){assert.ok(!body.current||['news','dashboard','breaking','special'].includes(body.current.kind));assert.ok(!JSON.stringify(body).includes('lease'));}results.push({name,status:r.status});
}
await writeFile(new URL('./evidence/hosted-http.json',import.meta.url),JSON.stringify(results,null,2)+'\n');console.log(JSON.stringify(results));
