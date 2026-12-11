import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
test('Sampled metrics queue is bounded, clears on logout and omits error details', async()=>{
  const text=await readFile('assets/js/perf.js','utf8');
  const handlers={}, batches=[];
  const context={ Math:Object.assign(Object.create(Math),{random:()=>0}), addEventListener:(event,fn)=>handlers[event]=fn,
    removeEventListener:event=>delete handlers[event], cancelAnimationFrame(){},clearTimeout(){},clearInterval(){},
    setInterval:fn=>{handlers.flush=fn},setTimeout(){}, matchMedia:()=>({matches:true}),
    performance:{now:()=>400,getEntriesByType:()=>[{transferSize:2048}]} };
  runInNewContext(text.replaceAll('export function','function'),context);
  context.monitor(data=>batches.push(data));
  context.screenReady('lobby',100,false);
  handlers.error({message:"private",url:"secret"});
  context.measureRpc("rpc_me",24,true);
  context.measureRpc("rpc_perf_report",1,true);
  await handlers.flush();
  assert.equal(JSON.stringify(batches).includes('secret'),false);
  assert.equal(JSON.stringify(batches).includes('private'),false);
  assert.deepEqual(Array.from(batches[0].p_samples,s=>s.m),['route','load','kb','js_error','rpc']);
  for(let n=0;n<40;n++)context.measureRpc('rpc_me',33,false);
  await handlers.flush();
  assert.equal(batches[1].p_samples.length,32);
  context.measureRpc('rpc_me',33,false);
  context.monitor(null);
  await handlers.flush();
  assert.equal(batches.length,2);
  assert.equal(handlers.error,undefined);
});
