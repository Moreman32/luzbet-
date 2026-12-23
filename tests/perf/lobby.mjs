// Run from repository root with node tests/perf/lobby.mjs
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const staging = process.env.PERF_ROOT;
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
      const body = await readFile((staging ? staging+"/" : "")+path).catch(()=>null);
      if (!body) return route.abort();
      return route.fulfill({body,contentType:/\.m?js$/.test(path)?'text/javascript':path.endsWith('.css')?'text/css':path.endsWith('.html')?'text/html':'application/octet-stream'});
    });
    await page.addInitScript(() => {
      window.calls = [];
      new MutationObserver((_,observer)=>{ if(document.querySelector(".lobby")){ window.readyAt=performance.now();window.waitingForStats=document.querySelector(".kpis").innerText.includes("…");observer.disconnect(); }}).observe(document,{childList:true,subtree:true});
      window.__lbReplay = {
        sb:{from:()=>({maybeSingle:async()=>({data:null}),order(){return this},limit:async()=>({data:[]}),select(){return this},eq(){return this},single:async()=>({data:null})}),auth:{mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:"aal2"}}),listFactors:async()=>({data:{totp:[{status:"verified"}]}})},onAuthStateChange(cb){window.authEvent=cb},setSession:async()=>({}),getSession:async()=>({data:{session:{}}})}},
        async rpc(name){
          calls.push(name);
          await new Promise(resolve=>setTimeout(resolve,150));
          if(name==='rpc_year_certificate') return {rounds:4100,bet:41000,pay:82000};
          if(name==='rpc_achievements_check') return {new:[],list:[],earned:0,total:0};
          if(name==='rpc_perf_report') return {rows:[{metric:'load',label:'lobby',version:'2.9.0',device:'mobile',n:10,mean:340,pct:[300,400,480]}],trend:[{metric:'load',bucket:0,mean:340,n:10}],tv:[]};
          if(name==='rpc_me') return {id:1,role:'owner',username:'test',displayName:'Test',balance:42,seed:{serverSeedHash:"mock",nextNonce:1},daily:{amount:50}};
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
    assert.equal(await page.locator('a[href^="#/line"],.ln-teaser').count(),0);
    assert.equal(await page.locator('.tabbar a').count(),5);
    assert.equal(await page.evaluate(()=>calls.includes('rpc_line_list')),false);
    await page.locator('.ny-order button').click({timeout:3000});
    const news=page.locator('.games-update');
    await news.waitFor({timeout:3000});
    assert.match(await news.innerText(),/Бусинк/);
    assert.deepEqual(await news.locator('a').evaluateAll(nodes=>nodes.map(a=>a.hash)),['#/radar','#/polar','#/eggs']);
    assert.ok(await news.evaluate(el=>el.scrollWidth<=el.clientWidth));
    await news.getByRole('button',{name:'Закрыть новость об играх'}).click();
    assert.equal(await news.count(),0);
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
    assert.equal(await news.count(),0);
    assert.equal(await page.locator('.lb-tile').count(),12);
    assert.equal(await page.locator('a[href="#/slots"]').count(),0);
    await page.evaluate(()=>{location.hash='#/roulette'});
    if (!staging) await page.waitForFunction(()=>performance.getEntriesByType('resource').some(r=>r.name.includes('game-kit.js')),null,{timeout:3000});
    await page.waitForSelector('.game-switch',{timeout:3000});
    await page.getByText('Следующий nonce:',{exact:false}).first().waitFor({timeout:3000});
    for(const game of ['mines','crash','dice','higher_lower','blackjack','horse','plinko']){
      await page.evaluate(key=>{location.hash='#/'+key},game);
      await page.waitForSelector('.game-switch a.on[href="#/'+game+'"]',{timeout:3500});
    }
    await page.evaluate(()=>{location.hash='#/office'});
    await page.waitForSelector('.office-tile',{timeout:3000});
    assert.equal(await page.locator('a[href^="#/line"]').count(),0);
    assert.equal(await page.evaluate(()=>calls.includes('rpc_line_list')),false);
    await page.evaluate(()=>{location.hash='#/profile'});
    await page.waitForSelector('.ng1-rows',{timeout:3500});
    assert.equal(await page.evaluate(()=>calls.filter(n=>n==='rpc_year_certificate').length),1);
    await page.evaluate(()=>{location.hash='#/admin'});
    await page.getByRole('button',{name:'Скорость',exact:true}).click({timeout:3000});
    await page.waitForSelector('.perf-bars',{timeout:3000});
    assert.equal(await page.locator('.perf-bars>div').count(),12);
    assert.ok(await page.locator('.perf-bars').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    if(process.env.PERF_SCREEN) await page.screenshot({path:process.env.PERF_SCREEN+width+'.png',fullPage:true});
    if (process.env.CHECK_VAULTS) {
      await page.evaluate(()=>{
        window.noStats=false; const api=window.__lbReplay, previous=api.rpc;
        api.sb.from=()=>({select(){return this},eq(){return this},order(){return this},range(){return this},limit(){return this},data:[]});
        api.rpc=async(name,args)=>{
          if(name==='rpc_egg_extra') return {ticket:'ticket'};
          if(name==='rpc_egg_hunt')return {items:[{id:'night_air',title:'Студия',reward:1000,kind:'egg'}]};
          if(name==='rpc_night_shift'){
            if(args.p_lock==='notes')return {notes:Object.fromEntries(Array.from({length:10},(_,i)=>[i,'Т']))};
            window.solution=args;return {solved:true,fresh:true,letter:'Т',reward:300};
          }
          if(name==='rpc_site_vault') {window.solution=args;return {solved:true,fresh:true,title:'Найдено',reward:200};}
          return previous(name,args);
        };
      });
      page.setDefaultTimeout(4000);
      for(const [route,selector,id,keys,answer] of [
        ['lobby','.hero-title em','dial','112','LLR'],['lobby','.lb-welcome > .eyebrow','pager','43556','43556'],
        ['office','.office-stamp','stamp','312','312'],['office','.office-hero > .eyebrow','legal','231','231'],
        ['rating','.meme-sticker','podium','231','231'],['profile','.game-head > .badge.gold','badge','3214','3214'],
        ['history','.meme-sticker','tape','213','213'],['fairness','.game-head .eyebrow','mirror','7604','7604'],
        ['eggs','.hunt .game-head .eyebrow','nest','3142','3142'],['eggs','.hunt-progress .eyebrow','signal','111222111','...---...']
      ]){
        await page.evaluate(r=>{location.hash='#/'+r},route);
        await page.locator(selector+'[aria-haspopup="dialog"]').first().click();
        for(const k of keys) await page.locator('.vault-buttons button').nth((Number(k)||10)-1).click();
        await page.locator('.vault-display').filter({hasText:'Найдено'}).waitFor();
        assert.deepEqual(await page.evaluate(()=>window.solution),{p_ticket:'ticket',p_lock:id,p_answer:answer});
        await page.locator('.site-vault').getByText('Закрыть').click();
        console.log(width,id);
      }
      for(const [route,selector,id,answer] of [
        ['lobby','#games > .row .eyebrow','power','110101001'],['lobby','.lb-memo .eyebrow','fax','0111010001101011000101110'],
        ['office','.office-hero h1','safe','5072'],['history','.game-head .eyebrow','tower','13123213212313'],
        ['rating','.rating-head .eyebrow','horse','18349276'],['profile','.grid .meme-sticker','clock','0240'],
        ['fairness','.card.gilded > h3','grid','СЛЕД'],['profile','.grid .card > .eyebrow','bits','7316'],
        ['office/rules','.office .game-head .eyebrow','maze','RDDRURDD'],['history','.game-head h1','train','4231'],
        ['eggs','#night-journal','air','ТАЙНЫЙЭФИР']
      ]){
        await page.evaluate(r=>{location.hash='#/'+r},route);
        await page.locator(selector+'[aria-haspopup="dialog"]').first().click();
        const panel=page.locator('.night-panel');
        const tiles=panel.locator('.shift-grid button');
        if(['power','fax'].includes(id)){
          for(const [i,d] of [...answer].entries())if(d==='1')await tiles.nth(i).click();
          if(id==='power')assert.equal(await panel.locator('.shift-readout').innerText(),'Горит окон · 0');
        }else if(['tower','horse'].includes(id)){
          for(const d of answer)await tiles.nth(Number(d)-1).click();
        }else if(id==='maze'){
          for(const d of answer)await panel.getByText('↑↓←→'['UDLR'.indexOf(d)],{exact:true}).click();
        }else await panel.locator('input').fill(answer);
        assert.ok(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1),id);
        await panel.getByText('Проверить',{exact:true}).click();
        await panel.getByText(/Найдено ·/).waitFor();
        assert.deepEqual(await page.evaluate(()=>window.solution),{p_ticket:'ticket',p_lock:id,p_answer:answer});
        await panel.getByText('Закрыть').click();
        console.log(width,id);
      }
    }
    // A background open must not start profile or decoration requests.
    await page.addInitScript(() => Object.defineProperty(document,'hidden',{value:true,configurable:true}));
    await page.goto('http://localhost/?ny=1&background=1#/lobby');
    await page.waitForLoadState('networkidle');
    assert.deepEqual(await page.evaluate(()=>calls),[]);
    await visibility(false);
    await page.waitForSelector('.lobby',{timeout:3500});
    await page.waitForSelector('.kpis .loss',{timeout:1500});
    assert.equal(await page.evaluate(()=>calls.filter(n=>n==='rpc_me').length),1);
    assert.deepEqual(errors,[]);
    await page.close();
  }
} finally { await browser.close(); }
