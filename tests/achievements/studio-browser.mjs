import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const browser=await chromium.launch({channel:"chrome"});
try {
 const page=await browser.newPage({reducedMotion:'reduce'});
 await page.route('**/*',async route=>{
   const path=new URL(route.request().url()).pathname;
   if(path==='/') return route.fulfill({contentType:'text/html',body:'<!doctype html><link rel="stylesheet" href="/assets/css/app.css"><link rel="stylesheet" href="/assets/css/games.css"><main></main>'});
   if(!path.startsWith('/assets/')&&!path.startsWith('/tv/assets/'))return route.abort();
   await route.fulfill({body:await readFile('.'+path),contentType:path.endsWith('css')?'text/css':path.endsWith('.webp')?'image/webp':path.endsWith('.svg')?'image/svg+xml':'text/javascript'});
 });
 for(const width of [375,1280]) for(const game of ['keno','coins']){
   await page.setViewportSize({width,height:850});
   await page.goto('http://localhost/');
   await page.evaluate(async game=>{
     const rules={minBet:10,maxBet:5000,pay100:game==='keno'?[0,40,300,2820]:[776,258,258,776]};
     window.__lbReplay={sb:{from(){return this},select(){return this},eq(){return this},maybeSingle(){return {data:{id:'test',rules}}}},
       rpc(name,args){(window.rounds??=[]).push(args);window.played=args;return {round:{bet:100,balance:1200,payout:game==='keno'?300:258,state:game==='keno'?{draws:[1,2,9],hits:2,multiplier:3}:{draws:[0,1,0],hits:1,multiplier:2.58}}}}};
     const {table}=await import('/assets/js/views/studio.js');
     await table(game).mount(document.querySelector('main'),{app:{me:{balance:1000},setBalance(){}}});
   },game);
   await page.locator('.gk-auto summary').click();
   const auto=page.locator('.gk-auto-btn');
   assert.equal(await auto.isDisabled(),game==='keno');
   if(game==='keno') for(const i of [0,1,2]) await page.locator('.studio-picks button').nth(i).click();
   await page.getByText('Поставить 100 ЛК').click();
   await page.locator('.gk-result').waitFor({timeout:3000});
   assert.equal(await page.evaluate(()=>window.played.p_game),game);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),game+' '+width);
   await page.getByLabel('Стоп при прибыли, ЛК').fill('300');
   await auto.click();
   assert.ok(await page.locator('.studio-picks button').first().isDisabled());
   await page.getByText('Цель по прибыли взята.',{exact:false}).waitFor({timeout:4000});
   const rounds=await page.evaluate(()=>window.rounds);
   assert.equal(rounds.length,3);
   assert.equal(new Set(rounds.map(r=>r.p_idempotency_key)).size,3);
   for(const r of rounds) assert.deepEqual(r.p_picks,game==='keno'?[1,2,3]:[1]);
   assert.ok(await page.locator('.studio-picks button').first().isEnabled());
   if(process.env.STUDIO_SHOTS) await page.locator('.studio-stage').screenshot({path:'/tmp/studio-'+game+width+'.png'});
   await page.locator('.studio-voice img').evaluate(img=>img.decode());
   await page.evaluate(async()=>{
     const {clues}=await import('/assets/js/studio-secrets.js');
     const {mount}=await import('/assets/js/views/eggs.js');
     window.requests=[];
     window.__lbReplay.rpc=async name=>{
       window.requests.push(name);
       return {items:Object.keys(clues).map(k=>({id:'studio_'+k,title:k,hint:'Подсказка',reward:200,kind:'egg'})),found:0,total:10,pool:2000,earned:0};
     };
     const main=document.querySelector('main');
     main.replaceChildren();
     await mount(main);
   });
   const archive=page.locator('.studio-decoder');
   if(game==='coins') await archive.getByRole('button',{name:'Совет',exact:true}).click();
   for(const i of game==='keno'?[3,0,2]:[1]) await archive.locator('.decoder-keys button').nth(i).click();
   await archive.getByText('Проверить версию').click();
   assert.match(await archive.locator('[role=status]').innerText(),game==='keno'?/· pi\./:/· echo\./);
   assert.deepEqual(await page.evaluate(()=>window.requests),['rpc_egg_hunt']);
   assert.ok(await archive.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   console.log(game,width,'OK');
 }
} finally {await browser.close()}
