import test from "node:test";
import assert from "node:assert/strict";
import { sudoNext, missingRoute, eggRank, nextBanner } from "../../assets/js/egg-logic.mjs";

test("sudo detector: background keys only, no false positives in inputs", () => {
  let seq = "";
  for (const k of ["s","u","d","o"]) seq = sudoNext(seq,k);
  assert.equal(seq, "sudo");
  assert.equal(sudoNext("sud","o",true),"");
  assert.equal(sudoNext("sud","Enter"),"");
  assert.equal(sudoNext("su","x"),"sux");
});

test("unknown hash sections are missing, registered routes stay registered", () => {
  const routes={lobby:1,profile:1,eggs:1};
  assert.equal(missingRoute("unregistered",routes),true);
  assert.equal(missingRoute("eggs",routes),false);
  assert.equal(missingRoute("constructor",routes),true);
});

test("all five ranks and boundaries, including 25 and 26", () => {
  const expected=[
    [0,"Без допуска к раскопкам"],[1,"Стажёр-археолог"],[4,"Стажёр-археолог"],
    [5,"Младший раскопщик"],[10,"Старший смотритель архива"],
    [18,"Хранитель запасников"],[25,"Хранитель запасников"],
    [26,"Главный археолог конторы"]];
  for(const [count,title] of expected) assert.equal(eggRank(count),title);
});

test("TV queues never overlap or start during intro / breaking news", () => {
  const queue=[{id:"first"},{id:"second"}];
  assert.equal(nextBanner({id:"active"},queue,false),null);
  assert.equal(nextBanner(null,queue,true),null);
  assert.deepEqual(nextBanner(null,queue,false),queue[0]);
  assert.deepEqual(queue.map(x=>x.id),["first","second"]);
});
