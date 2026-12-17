import test from 'node:test'
import assert from 'node:assert/strict'
import {signals, aggregate, tiers} from '../../exchange/model.mjs'

const time=Date.UTC(2026,11,17,12)
const company=()=>({
  level:0, capital:tiers[0].capital, score:0, momentum:0, streak:0,
  activity:[], days:[], book:{}, flow:{}
})
const react=(net,best=net,worst=net)=>signals(company(),{net,best:Math.max(0,best),worst:Math.min(0,worst)},time)

test('game results push the base quote in the correct direction',()=>{
  const win=react(100)
  const loss=react(-100)
  assert.ok(win.base>1000,'game win must visibly increase price')
  assert.ok(loss.base<1000,'game loss must visibly decrease price')
  assert.ok(win.score>0)
  assert.ok(loss.score<0)
})

test('bigger game results move the base quote more than smaller ones',()=>{
  const smallWin=react(10),largeWin=react(300)
  const smallLoss=react(-10),largeLoss=react(-300)
  assert.ok(largeWin.base>smallWin.base)
  assert.ok(largeLoss.base<smallLoss.base)
})

test('one signal remains bounded and preserves price limits',()=>{
  const win=react(100000)
  const loss=react(-100000)
  assert.ok(win.score<=.65)
  assert.ok(loss.score>=-.75)
  assert.ok(win.base<=Math.round(1000*Math.exp(.65)))
  assert.ok(loss.base>=Math.round(1000*Math.exp(-.75)))
})

test('several rounds in a five-minute window use their net result',()=>{
  const result=aggregate([{kind:'game',value:100},{kind:'game',value:-40}])
  assert.equal(result.net,60)
  assert.equal(result.best,100)
  assert.equal(result.worst,-40)
  assert.ok(signals(company(),result,time).base>1000)
})

test('non-game achievements still affect price independently',()=>{
  const result=signals(company(),aggregate([{kind:'achievement'}]),time)
  assert.ok(result.base>1000)
})
