// Actual production modules and CSS against an isolated PGlite DB. No live network or user data.
import { createServer } from 'node:http';
import { readFile,mkdir } from 'node:fs/promises';
import { resolve,extname } from 'node:path';
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { createDB } from './local-db.mjs';
import { q,value,player,round,check } from './fixtures.mjs';
const db=await createDB(),u=await player(db);
await round(db,u,{bet:10000});await check(db);
await round(db,u,{game:'mines',bet:10,payout:100,state:{phase:'CASHED',revealed:Array.from({length:10},(_,i)=>i)}});await check(db);
for(const id of ['logo','drop','select'])await q(db,'select private.egg_award($1,$2)',[u,id]);
const root=resolve(new URL('../../',import.meta.url).pathname),out=resolve(root,'tests/achievements/screenshots');await mkdir(out,{recursive:true});
const errors=[];const calls=[];
const server=createServer(async(req,res)=>{
 try{
 if(req.url==='/fixture-rpc'){
  let body='';for await(const chunk of req)body+=chunk;
  const {name,args={}}=JSON.parse(body);calls.push({name,args});
  const allowed={rpc_achievements_check:[],rpc_egg_hunt:[],rpc_egg_extra:['p_event','p_data'],rpc_egg_tv_code:['p_code']};
  if(!Object.hasOwn(allowed,name))throw Error('not_fixture_rpc');
  const argsList=allowed[name];let result=await value(db,`select public.${name}(${argsList.map((_,i)=>'$'+(i+1)).join(',')})`,argsList.map(k=>typeof args[k]==='object'?JSON.stringify(args[k]):args[k]));
  if(name==='rpc_achievements_check')result.new=[];
  res.setHeader('content-type','application/json');res.end(JSON.stringify(result));return;
 }
 const url=new URL(req.url,'http://localhost'),path=resolve(root,'.'+decodeURIComponent(url.pathname));
 if(!path.startsWith(root+'/'))throw Error('path');
 res.setHeader('content-type',({'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png','.webp':'image/webp'})[extname(path)]||'application/octet-stream');
 res.end(await readFile(path));
 }catch(e){res.statusCode=500;res.end(e.message);}
});
await new Promise((r,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',r);});const port=server.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true,channel:process.env.PLAYWRIGHT_CHANNEL || undefined});const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(`http://127.0.0.1:${port}/tests/achievements/visual.html`);
 await page.waitForSelector('.ach');await page.screenshot({path:out+'/01-achievements.png',fullPage:true});
 await page.getByRole('button',{name:'Секретные',exact:true}).click();assert.equal(await page.locator('.ach').count(),5);
 assert.equal(await page.locator('.ach.got').count(),1);await page.screenshot({path:out+'/02-secret-filter.png'});
 await page.selectOption('[aria-label="Сортировка ачивок"]','near');
 await page.evaluate(async()=>window.fixtureRoute('eggs'));await page.waitForSelector('.hunt-item');
 assert.match(await page.locator('.hunt-progress').innerText(),/из 45/);
 await page.screenshot({path:out+'/03-eggs.png',fullPage:true});
 await page.keyboard.press('Shift+Backquote');await page.waitForSelector('.egg-console');
 await page.screenshot({path:out+'/04-mysql-console.png'});
 await page.getByRole('textbox',{name:'Команда консоли'}).fill('SHOW GRANTS;');await page.getByRole('button',{name:'Выполнить',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('.egg-console-output')?.textContent.includes('GRANT'));
 await page.keyboard.press('Escape');
 const before=calls.length;await page.getByRole('textbox',{name:'Код с телевизора'}).fill('rollback');await page.waitForTimeout(100);
 assert.ok(!calls.slice(before).some(x=>x.args?.p_event==='typing'));
 // A route change disposes every extra handler; a single key results in a single observation.
 await page.evaluate(async()=>{await window.fixtureRoute('eggs');await window.fixtureRoute('eggs');});
 await page.locator('h1').click();const base=calls.filter(x=>x.args?.p_event==='typing').length;
 await page.keyboard.type('x');await page.waitForTimeout(150);
 assert.equal(calls.filter(x=>x.args?.p_event==='typing').length-base,1);
 await page.evaluate(()=>document.querySelector('.toasts')?.replaceChildren());
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:out+'/05-eggs-mobile.png'});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.setViewportSize({width:1440,height:1000});await page.evaluate(async()=>window.fixtureRoute('tv'));
 await page.waitForSelector('#eggBanner.on');await page.screenshot({path:out+'/06-tv-achievement.png'});
 assert.match(await page.locator('#eggBanner').innerText(),/получил\(а\)/);
 assert.equal(errors.length,0,errors.join('\n'));
 console.log('Production UI verified: filters, secrets, catalogue, console, input isolation, cleanup, mobile overflow, TV banner.');
}finally{await browser?.close();await new Promise(r=>server.close(r));await db.close();}
