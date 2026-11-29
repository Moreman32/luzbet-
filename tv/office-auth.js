import {SUPABASE_URL,SUPABASE_KEY} from '../assets/js/config.js?v=2.3.8';
export {SUPABASE_URL,SUPABASE_KEY};
export const officeRequested=new URLSearchParams(location.search).get('office')==='1';
export const tvAuth=officeRequested&&window.supabase?window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false,storageKey:'luzbet2-auth'}}):null;

if(tvAuth)tvAuth.auth.onAuthStateChange((event,session)=>{if(!session||event==='SIGNED_OUT')window.dispatchEvent(new Event('tv-office-auth-lost'))});

// Restricted device credential, never a user/admin JWT or a URL parameter.
export function deviceToken(){if(!officeRequested)return null;try{return localStorage.getItem('luzbet-tv-device')||null}catch{return null}}
export function forgetDevice(){try{localStorage.removeItem('luzbet-tv-device')}catch{}window.dispatchEvent(new Event('tv-office-auth-lost'))}
export function registerDevice(token){if(!/^[a-f0-9]{64}$/.test(token))throw Error('Неверный токен устройства');localStorage.setItem('luzbet-tv-device',token);location.reload()}
