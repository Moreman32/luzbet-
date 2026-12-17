import test from 'node:test'
import assert from 'node:assert/strict'
import {signals, aggregate, tiers} from '../../exchange/model.mjs'

const now=Date.UTC(2026,11,17,12)
const company=(overrides={})=>({
  level:0,base:1000,score:0,momentum:0,streak:0,
  activity:[],days:[],book:{},flow:{},...overrides
})
const game=net=>aggregate([{kind:'game',value:net}])

test('game results move quotes in the same direction, scaled by magnitude',()=>{
  const small=signals(company(),game(10),now)
  const medium=signals(company(),game(50),now)
  const large=signals(company(),game(500),now)
  assert.ok(1000<small.base && small.base<medium.base && medium.base<=large.base)
  assert.ok(medium.base>=1100,'ordinary win should make a visible move')
  assert.ok(signals(company(),game(-50),now).base<900,'ordinary loss should make a visible move')
})

test('quiet clearing periods do not create synthetic volatility',()=>{
  const unchanged=signals(company(),aggregate([]),now)
  assert.equal(unchanged.base,1000)
  assert.equal(unchanged.momentum,0)
})

test('strong trends still dampen price moves instead of reversing their sign',()=>{
  const trending=company({score:1.5,momentum:.5,streak:2})
  const after=signals(trending,game(50),now)
  assert.ok(after.base>Math.round(1000*Math.exp(trending.score*.951)))
})

test('single-period impulses remain bounded and company-tier pricing is respected',()=>{
  for(let level=0;level<tiers.length;level++){
    const c=company({level})
    const up=signals(c,game(100000),now)
    const down=signals(c,game(-100000),now)
    assert.ok(up.score<=.48+1e-10)
    assert.ok(down.score>=-.60-1e-10)
    assert.ok(up.base>1000&&down.base<1000)
  }
})
