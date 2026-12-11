// Run from repository root with node tests/perf/lobby.mjs
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const browser = await chromium.launch({executablePath: process.env.CHROME || undefined, args:['--no-sandbox']});
try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({viewport:{width,height:900}});
    const errors = [], resources = [];
    page.on('request', request=>resources.push(new URL(request.url()).pathname));
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/functions/v1/v2-login') return route.fulfill({json:{access_token:'test',refresh_token:'test'}});
      if (url.origin !== 'http://localhost') return route.abort();
      const path = url.pathname.slice(1) || 'index.html';
      const body = await readFile(path).catch(()=>null);
      if (!body) return route.abort();
      return route.fulfill({body,contentType:/\.m?js$/.test(path)?'text/javascript':path.endsWith('.css')?'text/css':path.endsWith('.html')?'text/html':'application/octet-stream'});
    });
    await page.addInitScript(() => {
      window.calls = [];
      new MutationObserver((_,observer)=>{ if(document.querySelector(".lobby")){ window.readyAt=performance.now();window.waitingForStats=document.querySelector(".kpis").innerText.includes("…");observer.disconnect(); }}).observe(document,{childList:true,subtree:true});
      window.__lbReplay = {
        sb:{from:()=>({select(){return this},eq(){return this},single:async()=>({data:null})}),auth:{onAuthStateChange(cb){window.authEvent=cb},setSession:async()=>({}),getSession:async()=>({data:{session:{}}})}},
        async rpc(name){
          calls.push(name);
          await new Promise(resolve=>setTimeout(resolve,150));
          if(name==='rpc_me') return {id:1,username:'test',displayName:'Test',balance:42,seed:{serverSeedHash:"mock",nextNonce:1},daily:{amount:50}};
          if(name==='rpc_my_stats' && window.noStats) throw Error('offline');
          if(name==='rpc_my_stats') return {net:-42,rounds:17};
          if(name==='rpc_egg_journal') return {items:['leet','error404','devil_dozen','seed_luzbet'].map(id=>({id}))};
          return {server_time:new Date().toISOString()};
        }
      };
    });
    await page.goto('http://localhost/?ny=1#/lobby');
    await page.waitForSelector('.lobby',{state:"attached",timeout:3500}).catch(async e=>{throw Error(errors.join() || await page.locator('body').innerText())});
    const result = await page.evaluate(()=>({ms:Math.round(window.readyAt),profile:calls.filter(n=>n==='rpc_me').length,pending:window.waitingForStats}));
    console.log(width,result);
    await page.waitForSelector('.kpis .loss',{timeout:1500});
    assert.equal(result.profile,1);
    assert.ok(!resources.some(path=>/\/(game-kit|shared|rare|line)\.js$/.test(path)));
    assert.equal(result.pending,true);
    const liveCount = () => page.evaluate(()=>calls.filter(n=>n==='rpc_tv_live').length);
    const visibility = hidden => page.evaluate(value=>{
      Object.defineProperty(document,'hidden',{value,configurable:true});
      document.dispatchEvent(new Event('visibilitychange'));
    },hidden);
    assert.equal(await liveCount(),1);
    await visibility(true);
    assert.equal(await liveCount(),1);
    await visibility(false);
    await visibility(false);
    assert.equal(await liveCount(),2);
    await page.evaluate(()=>{window.noStats=true;location.hash='#/lobby?test=1'});
    await page.waitForFunction(()=>document.querySelector('.kpis')?.innerText.includes('—'),null,{timeout:3000});
    assert.equal(await page.evaluate(()=>calls.filter(n=>n==='rpc_me').length),2);
    await page.evaluate(()=>authEvent('SIGNED_OUT'));
    await visibility(false);
    assert.equal(await liveCount(),2);
    await page.fill('#lg-user','test');
    await page.fill('#lg-pass','test');
    await page.locator('form').evaluate(form=>form.requestSubmit());
    await page.waitForSelector('.lobby',{timeout:3000});
    assert.equal(await liveCount(),3);
    await page.evaluate(()=>{location.hash='#/roulette'});
    await page.waitForFunction(()=>performance.getEntriesByType('resource').some(r=>r.name.includes('game-kit.js')),null,{timeout:3000});
    await page.waitForSelector('.game-switch',{timeout:3000});
    await page.getByText('Следующий nonce:',{exact:false}).first().waitFor({timeout:3000});
    assert.deepEqual(errors,[]);
    await page.close();
  }
} finally { await browser.close(); }
