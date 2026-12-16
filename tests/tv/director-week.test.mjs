import test from 'node:test';
import assert from 'node:assert/strict';
import {access} from 'node:fs/promises';
import {directorEpisode} from '../../tv/director-week.mjs';

test('Seven episodes, two poses per episode, no reruns outside the week',async()=>{
  const text=new Set();
  for(let day=20261216;day<=20261222;day++){
    const e=directorEpisode(String(day));
    for(const frame of e.frames) await access('tv/'+frame);
    for(const line of [...e.lines,e.ticker]) text.add(line);
  }
  assert.equal(text.size,21);
  for(const d of [20261215,20261223,20271216]) assert.equal(directorEpisode(d),null);
});
test('Nicosia programme changes at noon and 18:00 with 21 distinct scenes',async()=>{
  const keys=new Set(), lines=new Set();
  for(let day=20261216;day<=20261222;day++){
    for(const hour of [0,11,12,17,18,23]){
      const e=directorEpisode(day,hour);
      keys.add(e.key);
      for(const line of e.lines) lines.add(line);
      for(const frame of e.frames) await access('tv/'+frame);
    }
  }
  assert.equal(keys.size,21);
  assert.equal(lines.size,42);
});
