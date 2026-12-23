import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createDB} from "./local-db.mjs";
import {player,value,q} from "./fixtures.mjs";
const db=await createDB();
await player(db,100000);
const browser=await chromium.launch({channel:"chrome"});
try {
 const page=await browser.newPage({reducedMotion:'reduce'});
 await page.route('**/*',async route=>{
   const path=new URL(route.request().url()).pathname;
   if(path==='/') return route.fulfill({contentType:'text/html',body:'<!doctype html><link rel="stylesheet" href="/assets/css/app.css"><link rel="stylesheet" href="/assets/css/games.css"><main></main>'});
   if(!path.startsWith('/assets/')&&!path.startsWith('/tv/assets/'))return route.abort();
   await route.fulfill({body:await readFile('.'+path),contentType:path.endsWith('css')?'text/css':path.endsWith('.webp')?'image/webp':path.endsWith('.svg')?'image/svg+xml':'text/javascript'});
 });
 page.setDefaultTimeout(4000);
 page.on("pageerror",e=>console.error(e));
 await page.exposeFunction("play",async(name,a)=>{
   if(name==="rpc_polar_play") return value(db,"select public.rpc_polar_play($1,$2,$3,$4)",[a.p_game,a.p_bet,a.p_plan,a.p_idempotency_key]);
   if(name==="rpc_polar_finish") return value(db,"select public.rpc_polar_finish($1,$2,$3)",[a.p_round_id,a.p_pool,a.p_idempotency_key]);
   if(name==="rpc_egg_hunt") return value(db,"select public.rpc_egg_hunt()");
   return {};
 });
 for(const width of [375,1280]) for(const game of ["radar","polar"]){
   await page.setViewportSize({width,height:900});
   const rules=await value(db,"select rules from public.game_rule_versions where game_slug=$1 and is_current",[game]);
   const mount=async()=>{
     const activeRounds=await value(db,"select coalesce(jsonb_agg(private.round_public(r)),'[]') from public.casino_rounds r where status='active'");
     await page.goto("http://localhost/");
     await page.evaluate(async({game,rules,activeRounds})=>{
       window.__lbReplay={sb:{from(){return this},select(){return this},eq(){return this},maybeSingle(){return {data:{id:"test",rules}}}},rpc:window.play};
       const {table}=await import("/assets/js/views/polar.js");
       await table(game).mount(document.querySelector("main"),{app:{me:{balance:100000,activeRounds},setBalance(){}}});
     },{game,rules,activeRounds});
   };
   await mount();
   if(game==="radar"){
     await page.locator(".ar-sector").last().click();
     const before=await value(db,"select count(*) from casino_rounds");
     await page.getByText("Проверить секретный план бесплатно").click();
     await page.getByText(/Совпадение! «За полночь»/).waitFor();
     assert.equal(await value(db,"select count(*) from casino_rounds"),before);
     for(let w=1;w<=7;w++){
       await page.getByRole("button",{name:"Ширина "+w+" из 8",exact:true}).click();
       assert.equal(await page.locator(".ar-sector.lit").count(),w);
       assert.equal(await page.locator(".ar-sector").nth((7+w)%8).getAttribute("aria-pressed"),"false");
     }
     assert.match(await page.locator(".ar-center").innerText(),/87,5%/);
     if(process.env.RADAR_SHOTS) await page.locator(".dice-layout").screenshot({path:"/tmp/beam"+width+".png"});
     for(let i=0;i<8;i++){
       await page.locator(".ar-sector").nth(i).click();
       assert.equal(await page.locator(".ar-sector.start").innerText(),String(i+1));
     }
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   } else await page.locator(".ar-ship").last().click();
   await page.locator(".dice-layout .primary").last().click();
   if(game==="polar"){
     await page.getByText("Идти дальше").waitFor();
     await mount();
     if(width===375){
       await page.locator(".ar-ship:enabled").first().click();
       await page.locator(".ar-ship:enabled").nth(1).click();
       await page.getByText("Идти в сцепке").click();
     } else await page.getByText(/^Забрать /).click();
   }
   await page.locator(".gk-result").waitFor();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),game+" "+width);
   const [record]=await q(db,"select to_jsonb(r) as r, private.secret_of(r.seed_id) as seed from public.casino_rounds r order by created_at desc limit 1");
   const checks=await page.evaluate(async({record,rules})=>{
     const {checkRound}=await import("/assets/js/views/fairness.js");
     return checkRound(record.r,record.seed,[],rules);
   },{record,rules});
   assert.ok(checks.every(c=>c[1]),JSON.stringify(checks));
   await page.evaluate(async()=>{
     const {mount}=await import("/assets/js/views/eggs.js");
     const root=document.querySelector("main");
     root.replaceChildren();
     await mount(root);
   });
   assert.equal(await page.locator(".north-archive .hunt-item").count(),10);
   await page.locator(".north-archive > details > summary").nth(game==="radar"?0:1).click();
   await page.locator(".north-archive a[href='#/"+game+"']").waitFor();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   console.log(game,width,"passed");
 }
} finally { await browser.close(); await db.close(); }
