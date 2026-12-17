import test from 'node:test'
import assert from 'node:assert/strict'
import {dividendContribution,dividendPayoutCap} from '../../exchange/model.mjs'

test('trading commissions fund larger dividends while retaining a collateral buffer',()=>{
  const fee=3000, ownerCut=500
  const fund=dividendContribution(fee,ownerCut)
  assert.equal(fund,2000)
  assert.ok(fund<=fee-ownerCut)
  assert.equal(fee-ownerCut-fund,500)
})

test('higher owner commission does not lead to negative funding',()=>{
  assert.equal(dividendContribution(300,225),60)
  assert.equal(dividendContribution(100,110),0)
})

test('a profitable day can distribute thousands of LK from a funded pool',()=>{
  // Reserve = 5000 LK; +20000 LK game profits yields up to 3000 LK.
  assert.equal(dividendPayoutCap(500000,20000),300000)
})

test('dividend payout cannot exceed actual accrued reserve',()=>{
  assert.equal(dividendPayoutCap(10000,50000),10000)
  assert.equal(dividendPayoutCap(0,50000),0)
})

test('flat and losing days do not distribute ordinary dividends',()=>{
  assert.equal(dividendPayoutCap(100000,0),0)
  assert.equal(dividendPayoutCap(100000,-20000),0)
})
