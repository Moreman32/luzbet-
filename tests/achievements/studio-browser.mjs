import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const browser=await chromium.launch({channel:"chrome"});
try {
 const page=await browser.newPage({reducedMotion:'reduce'});
 await page.route('**/*',async route=>{
   const path=new URL(route.request().url()).pathname;
   if(path==='/') return route.fulfill({contentType:'text/html',body:'<!doctype html><link rel="stylesheet" href="/assets/css/app.css"><link rel="stylesheet" href="/assets/css/games.css"><main></main>'});
   if(!path.startsWith('/assets/'))return route.abort();
   await route.fulfill({body:await readFile('.'+path),contentType:path.endsWith('css')?'text/css':path.endsWith('.svg')?'image/svg+xml':'text/javascript'});
 });
 for(const width of [375,1280]) for(const game of ['keno','coins']){
   await page.setViewportSize({width,height:850});
   await page.goto('http://localhost/');
   await page.evaluate(async game=>{
     const rules={minBet:10,maxBet:5000,pay100:game==='keno'?[0,40,300,2820]:[776,258,258,776]};
     window.__lbReplay={sb:{from(){return this},select(){return this},eq(){return this},maybeSingle(){return {data:{id:'test',rules}}}},
       rpc(name,args){window.played=args;return {round:{bet:100,balance:1200,payout:game==='keno'?300:258,state:game==='keno'?{draws:[1,2,9],hits:2,multiplier:3}:{draws:[0,1,0],hits:1,multiplier:2.58}}}}};
     const {table}=await import('/assets/js/views/studio.js');
     await table(game).mount(document.querySelector('main'),{app:{me:{balance:1000},setBalance(){}}});
   },game);
   if(game==='keno') for(const i of [0,1,2]) await page.locator('.studio-picks button').nth(i).click();
   await page.getByText('Поставить 100 ЛК').click();
   await page.locator('.gk-result').waitFor({timeout:3000});
   assert.equal(await page.evaluate(()=>window.played.p_game),game);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),game+' '+width);
   if(process.env.STUDIO_SHOTS) await page.locator('.studio-stage').screenshot({path:'/tmp/studio-'+game+width+'.png'});
   console.log(game,width,'OK');
 }
} finally {await browser.close()}
