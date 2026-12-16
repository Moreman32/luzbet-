import {SUPABASE_URL,SUPABASE_KEY} from '/assets/js/config.js'
const client=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{storageKey:'luzbet2-auth',detectSessionInUrl:false}})
export async function exchangeFetch(path,options={}){
 const {data:{session}}=await client.auth.getSession()
 if(!session)throw Error('Войдите в ЛузБет и откройте биржу снова')
 return fetch(SUPABASE_URL+'/functions/v1/exchange'+path,{...options,headers:{...options.headers,apikey:SUPABASE_KEY,authorization:'Bearer '+session.access_token}})
}
