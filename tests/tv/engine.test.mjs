import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
// Ждём не только микрозадачи: загрузка кадров в engine проходит через несколько await подряд.
const flush=()=>new Promise(r=>setImmediate(r));
const moduleURL=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
test('480-second analytical pause returns to news and back without adding timers',async()=>{
 const nodes=new Map(),timers=[],timeouts=[];let shows=0,hides=0;
 const el=()=>({hidden:false,textContent:'',style:{setProperty(){}},clientWidth:1920,scrollWidth:2000,scrollHeight:1,offsetWidth:1,classList:{add(){},remove(){},toggle(){}},setAttribute(){},getAttribute(){return null},src:''});
 global.document={getElementById:id=>{if(!nodes.has(id))nodes.set(id,el());return nodes.get(id)},body:{classList:{toggle(){},add(){},remove(){},contains(){return false}}},documentElement:{}};
 global.window={addEventListener(){}};global.location={search:'?preview=1'};
 global.matchMedia=()=>({matches:false});global.getComputedStyle=()=>({lineHeight:'40px'});
 global.Image=class{set src(v){queueMicrotask(()=>this.onload?.())}};
 const old={fetch:global.fetch,setInterval:global.setInterval,setTimeout:global.setTimeout,clearTimeout:global.clearTimeout};
 global.setInterval=(fn,ms)=>{timers.push({fn,ms});return timers.length};global.setTimeout=(fn,ms)=>{timeouts.push({fn,ms});return timeouts.length};global.clearTimeout=()=>{};
 global.fetch=async path=>({ok:true,json:async()=>String(path).includes('host.json')?{desk:{idle:'assets/host/desk-idle.webp'},calculator:{idle:'assets/host/calculator-idle.webp'}}:{version:1,stories:[{id:'test',program:'news',headline:'Тестовый выпуск',body:'Тестовая новость для проверки сетки эфира.'}]}});
 global.__tvEngineTest={show:()=>shows++,hide:()=>hides++};
 try{
  let source=await readFile(new URL('../../tv/engine.js',import.meta.url),'utf8');
  source=source.replace(/import \{ showInventory \} from [^;]+;/,'const showInventory=()=>{};');
  source=source.replace(/import \{ loadShopAvatars, paintPortrait \} from [^;]+;/,'const loadShopAvatars=async()=>{},paintPortrait=()=>{};');
  source=source.replace(/import \{\s*startBroadcast\s*\} from [^;]+;/,'').replace(/import \{\s*setDashboardBroadcastPosition\s*\} from [^;]+;/,'').replace(/import \{\s*ensureOfficeConnection,\s*deviceToken\s*\} from [^;]+;/,'');
  // Версии в ?v= меняются при каждом релизе — подменяем импорты без привязки к номеру.
  source=source.replace(/import \{[^}]*\} from "\.\/show\.js\?v=\d+";/,'const configureShow=()=>{},renderShow=async()=>false,stopShow=()=>{},dashboardIntro=()=>{},tickerFor=()=>null,setLive=()=>{},syncShopGag=()=>{},reactToChallenge=()=>{};')
   .replace(/import \{ officeRequested \} from "\.\/office-auth\.js\?v=\d+";/,'const officeRequested=false;')
   .replace(/import \{ configureEggs, feedEggs \} from "\.\/eggs-banner\.js\?v=\d+";/,'const configureEggs=()=>{},feedEggs=()=>{};')
   .replace(/import \{ paintAiJoke \} from "\.\/ai-joke\.js\?v=\d+";/,'const paintAiJoke=()=>{};');
  source=source.replace(/"\.\/replay\.js\?v=\d+"/,JSON.stringify(moduleURL('export const nextReplay=async()=>null,showReplay=()=>false,replayAccess=async()=>false,clearReplay=()=>{},officeEnabled=()=>false;'))).replace(/"\.\/dashboard\.js\?v=\d+"/,JSON.stringify(moduleURL('export const showDashboard=()=>globalThis.__tvEngineTest.show(),hideDashboard=()=>globalThis.__tvEngineTest.hide(),dashboardRefresh=async()=>{},nextDashboardScreen=()=>{},setEggBoard=()=>{};')));
  await import(moduleURL(source));for(let i=0;i<20;i++)await flush();assert.equal(shows,1);assert.equal(timers.length,2);
  const tick=timers.find(t=>t.ms===1000).fn;
  for(let i=0;i<479;i++)tick();assert.equal(hides,0);tick();for(let i=0;i<20;i++)await flush();assert.equal(hides,1);
  for(let i=0;i<3;i++){for(const t of timeouts.splice(0))if(t.ms<3000)t.fn();await flush();}
  // Обычная (не срочная) шутка в демо-эфире держится 900 с — см. duration() в engine.js.
  for(let i=0;i<900;i++)tick();assert.ok(shows>=2);assert.equal(timers.length,2);
 }finally{Object.assign(global,old);delete global.__tvEngineTest}
});
