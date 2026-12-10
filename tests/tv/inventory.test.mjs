import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
test('office inventory uses server clock, clears at deadline and on office access loss',async()=>{
 let node=null,deadline;const events={};
 const old={window:global.window,document:global.document,setTimeout:global.setTimeout,clearTimeout:global.clearTimeout};
 global.window={addEventListener:(k,fn)=>events[k]=fn};
 global.document={getElementById:id=>id==='screen'?{append:x=>node=x}:node,createElement:()=>({style:{},remove(){node=null}})};
 global.setTimeout=(fn,ms)=>{deadline={fn,ms};return 1};global.clearTimeout=()=>{};
 try {
  const source=await readFile(new URL('../../tv/inventory.js',import.meta.url),'utf8');
  const {showInventory}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
  const now=Date.parse('2026-12-10T10:00:00Z'),v={code:'0042',until:new Date(now+30000).toISOString()};
  showInventory(v,false,now);assert.equal(node,null);
  showInventory(v,true,now);assert.match(node.textContent,/0042/);assert.equal(deadline.ms,30000);
  deadline.fn();assert.equal(node,null);
  showInventory(v,true,now+30000);assert.equal(node,null);
  showInventory(v,true,now-1);assert.equal(node,null);
  showInventory(v,true,now);events['tv-office-auth-lost']();assert.equal(node,null);
 } finally {Object.assign(global,old);}
});
