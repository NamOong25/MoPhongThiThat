import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { checkDictation } from '../src/practice.js';
import { listeningTiming } from '../src/listening-timing.js';

test('Dictation ignores case, punctuation and apostrophes; does not grade missing transcripts',()=>{
 assert.equal(checkDictation("  HE'S parking a truck! ", "He's parking a truck."),'correct');
 assert.equal(checkDictation("He’s parking a truck.", "He's parking a truck."),'correct');
 assert.equal(checkDictation("He's parking a car.", "He's parking a truck."),'wrong');
 assert.equal(checkDictation('','Hello.'),'blank');
 assert.equal(checkDictation('Hello',null),'blank');
});
for(let t=1;t<=10;t++)test('Listening practice ETS 2022 Test '+t+' covers each listening group and playable time range',async()=>{
 const data=JSON.parse(await readFile(new URL('../public/listening/ets-2022/test-'+t+'.json',import.meta.url),'utf8'));
 const timing=listeningTiming['ets-2022-test-'+t];
 assert.equal(data.test,t);
 assert.equal(data.groups.length,54);
 assert.deepEqual(data.groups.map(g=>[g.q,g.start,g.end]),timing.windows);
 assert.deepEqual([1,2,3,4].map(p=>data.groups.filter(g=>g.part===p).length),[6,25,13,10]);
 const ids=new Set();
 for(const group of data.groups){
  assert.ok(group.lines.length>=4);
  for(const line of group.lines){
   assert.ok(!ids.has(line.id));ids.add(line.id);
   assert.ok(line.start>=group.start&&line.end<=group.end&&line.start<line.end);
   assert.ok(line.text===null||typeof line.text==='string'&&line.text.trim().length>0);
  }
 }
});
