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
