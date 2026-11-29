// Start the static server on 4173 first. Uses synthetic, public data and never contacts AI.
const {chromium}=await import(process.env.TV_PLAYWRIGHT_MODULE||'playwright');import assert from 'node:assert/strict';import {readFile,mkdir,writeFile} from 'node:fs/promises';
const out=process.env.TV_QA_OUTPUT||'/private/tmp/luzbet-tv-qa';await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.TV_BROWSER_CHANNEL||'chrome',headless:true});
try{
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const p={rounds:1242,active_players:26,wagered:1250000,paid:1000000,player_net:-250000,house_net:250000};
 const stats={ok:true,version:2,timezone:'Asia/Nicosia',personal_data:false,participants:null,generated_at:new Date().toISOString(),today:p,week:p,month:p,all_time:p,hourly:Array.from({length:24},(_,hour)=>({hour,rounds:hour*2,wagered:1000,paid:500,player_net:-500})),daily:Array.from({length:14},(_,i)=>({day:'2026-11-'+String(i+1).padStart(2,'0'),rounds:i*10})),games:{today:[],week:[],month:[],all_time:[]},editorial_events:[]};
 await page.route('https://*.supabase.co/**',r=>r.fulfill({status:200,body:JSON.stringify(stats),contentType:'application/json'}));
 const scripts=JSON.parse(await readFile(new URL('../../tv/editorial/fallback-scripts.json',import.meta.url))).scripts;
 const report=[];
 for(const size of [{width:1920,height:1080},{width:3840,height:2160}]){
 await page.setViewportSize(size);await page.goto((process.env.TV_QA_URL||'http://127.0.0.1:4173')+'/tv/?preview=1&broadcast=1');await page.waitForSelector('#speech:visible');
 for(const {script} of scripts){const overflow=await page.evaluate(s=>{document.querySelector('#headline').textContent=s.headline;document.querySelector('#speech').textContent=s.body;const c=document.querySelector('#caption');return c.scrollHeight>c.clientHeight||document.querySelector('#speech').getBoundingClientRect().bottom>c.getBoundingClientRect().bottom},script);assert.equal(overflow,false,script.headline)}
 await page.screenshot({path:out+'/news-'+size.width+'.png'});report.push({size,libraryFits:50});
 }
 await page.getByRole('button',{name:'Тест Breaking',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#headline').textContent.includes('Министерство'));await page.screenshot({path:out+'/breaking.png'});
 await page.getByRole('button',{name:'Ускорение ×60',exact:true}).click();await page.waitForFunction(()=>document.querySelector('#headline').textContent==='Протокол ожидания');
 report.push({breakingResumed:true});
 // Move synthetic preview through the entire news hold to Dashboard.
 await page.waitForSelector('#dashboard:visible',{timeout:30000});await page.waitForTimeout(500);await page.screenshot({path:out+'/dashboard.png'});
 const kpis=await page.locator('.db-kpi').evaluateAll(nodes=>nodes.map(n=>({overflow:n.scrollWidth>n.clientWidth,width:n.clientWidth,height:n.clientHeight})));assert.ok(kpis.every(x=>!x.overflow));report.push({dashboardKpis:kpis});
 assert.deepEqual(errors,[]);await writeFile(out+'/report.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await browser.close()}
