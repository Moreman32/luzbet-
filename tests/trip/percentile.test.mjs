import test from 'node:test';
import assert from 'node:assert/strict';
import {percentile} from '../../assets/js/trip/dice.mjs';

test('Displayed percentile passes exactly on the same rolls as the server',()=>{
  const counts=Array(101).fill(0);
  for(let roll=0;roll<10000;roll++){
    const score=percentile({roll});
    counts[score]++;
    for(let chance=1;chance<=99;chance++)
      assert.equal(score>=101-chance,roll<chance*100);
  }
  assert.deepEqual(counts,[0,...Array(100).fill(100)]);
});

test('The front face shows the real result and labels are distinct',async()=>{
  const {faceValue}=await import('../../assets/js/trip/dice.mjs');
  for(let score=1;score<=100;score++){
    const labels=Array.from({length:12},(_,i)=>faceValue(score,i));
    assert.equal(labels[0],score);
    assert.equal(new Set(labels).size,12);
    assert.ok(labels.every(n=>n>=1&&n<=100));
  }
});
