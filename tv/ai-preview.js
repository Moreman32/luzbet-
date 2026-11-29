// The URL holds only a random expiring session ID; content requires admin JWT + MFA.
import {sb} from '../assets/js/api.js?v=2.3.8';
import {SUPABASE_URL,SUPABASE_KEY} from '../assets/js/config.js?v=2.3.8';
export async function loadLabPreview(){
 const id=location.hash.slice(1);if(!/^[a-f0-9-]{36}$/i.test(id))throw Error('Неверная сессия предпросмотра.');
 const {data}=await sb.auth.getSession();if(!data.session)throw Error('Войдите в режиссёрский центр.');
 const r=await fetch(SUPABASE_URL+'/functions/v1/tv-ai-lab',{method:'POST',headers:{Authorization:'Bearer '+data.session.access_token,apikey:SUPABASE_KEY,'Content-Type':'application/json'},body:JSON.stringify({action:'get_preview',payload:{id}}),cache:'no-store',signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error('Сессия истекла или нет административного доступа.');const {script:s}=await r.json();
 // Revocation is checked by short-lived server session, refresh and local sign-out events.
 sb.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'||!session)location.reload()});
 return [{id:'ai-preview',program:s.program,headline:s.headline,body:s.body,ticker:s.ticker,thought:'',kind:'satire',visual:{pose:s.pose,studio:s.studio,intro:s.intro},duration_seconds:s.duration_seconds}];
}
