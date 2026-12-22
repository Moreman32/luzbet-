import test from 'node:test'
import assert from 'node:assert/strict'
import {empty,issue,act,expansions,assertSolvent,advance} from '../../exchange/engine.mjs'
import {quote,unit,step,tier} from '../../exchange/model.mjs'

function setup(level=0){
  const s=empty()
  const c=issue(s,0,{name:'Волна',code:'SEA',level,logo:'orbit',color:'#88d8ba'})
  const send=(id,a)=>act(s,id,{code:c.code,...a})
  return {s,c,send}
}
test('wallet covers new holders immediately, without spending fees or overdrawing',()=>{
  const {s,c,send}=setup()
  for(const n of [1,2])send(n,{type:'trade',side:'buy',n,total:quote(c,'buy',n,n).net})
  const pay=(value,source='wallet')=>send(0,{type:'bonus',source,value})
  assert.throws(()=>pay(.01))
  assert.throws(()=>pay(.03,'fees'))
  assert.throws(()=>pay(.031))
  pay(.03)
  const fees=c.fees,before=s.users.map(u=>u.cash)
  assert.throws(()=>pay(before[0]/100+1))
  pay(12.36)
  assert.deepEqual(s.users.slice(0,3).map((u,i)=>u.cash-before[i]),[-1236,412,824])
  assert.equal(c.fees,fees)
  assert.equal(s.users[1].alerts.find(x=>x.dividend).dividend.pay,412)
  advance(s,s.t+6*step)
  const wallet=s.users[0].cash
  pay(.03,'fees')
  assert.equal(s.users[0].cash,wallet)
  assertSolvent(s)
})
test('repeat expansion preserves price, enforces cost and maximum',()=>{
  const {s,c,send}=setup()
  const initial=unit(c),reserve=c.cash
  const buy=({n,cost})=>send(0,{type:'expand',shares:n,cost})
  const first=expansions(c)[0]
  buy(first)
  assert.throws(()=>buy(first))
  const last=expansions(c).at(-1)
  buy(last)
  assert.equal(tier(c).float,200)
  assert.equal(unit(c),initial)
  assert.equal(c.cash,reserve+first.cost+last.cost)
  assert.deepEqual(expansions(c),[])
  assert.throws(()=>buy(last))
  assert.equal(expansions(setup(3).c).at(-1).n,1350)
  assertSolvent(s)
})
