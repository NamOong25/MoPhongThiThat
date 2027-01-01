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
 assert.equal(data.timingVersion,3);
 assert.equal(data.groups.length,54);
 assert.deepEqual(data.groups.map(g=>[g.q,g.start,g.end]),timing.windows);
 assert.deepEqual([1,2,3,4].map(p=>data.groups.filter(g=>g.part===p).length),[6,25,13,10]);
 const ids=new Set();
 let checked=0,total=0;
 for(const group of data.groups){
  assert.ok(group.lines.length>=4);
  let previous=group.start;
  let previousEnd=group.start;
  for(const line of group.lines){
   assert.ok(!ids.has(line.id));ids.add(line.id);
   assert.ok(line.start>=group.start&&line.end<=group.end&&line.start<line.end);
   assert.ok(line.start>=previous-.001,`Test ${t}, ${line.id}: starts must be ordered`);
   assert.ok(line.end-line.start>=.30,`Test ${t}, ${line.id}: clip too short`);
   assert.ok(previousEnd-line.start<=.65,`Test ${t}, ${line.id}: excessive overlap`);
   assert.ok(['word-aligned','partial','estimated'].includes(line.timingQuality));
   total++;if(line.timingQuality==='word-aligned')checked++;
   previous=line.start;
   previousEnd=line.end;
   assert.ok(line.text===null||typeof line.text==='string'&&line.text.trim().length>0);
  }
 }
 assert.ok(checked/total>=.84,`Test ${t}: too few clips matched to word timestamps`);
});
import { ets2027Exams } from '../src/ets-2027.js';
for (const [index, exam] of ets2027Exams.entries()) test('Listening practice ETS 2027 Test '+(index+1)+' has all 100 question groups, transcripts and valid clips',async()=>{
 const t=index+1;
 const data=JSON.parse(await readFile(new URL('../public/listening/ets-2027/test-'+t+'.json',import.meta.url),'utf8'));
 assert.equal(data.year,2027);
 assert.equal(data.test,t);
 assert.equal(data.groups.length,54);
 assert.deepEqual(data.groups.map(g=>g.q),exam.listening.map(g=>g.questions[0].id));
 assert.deepEqual([1,2,3,4].map(p=>data.groups.filter(g=>g.part===p).length),[6,25,13,10]);
 const ids=new Set();
 for (const [i,group] of data.groups.entries()) {
  const source=exam.listening[i];
  assert.ok(Math.abs(group.start-source.start)<.011&&Math.abs(group.end-source.end)<.011);
  assert.equal(group.part,source.part);
  assert.equal(group.last,source.questions.at(-1).id);
  assert.ok(group.lines.length>=4);
  if(group.part<=2)assert.equal(group.lines.length,4);
  else assert.deepEqual(group.lines.slice(-3).map(l=>l.label),source.questions.map(q=>'Câu hỏi '+q.id));
  let previous=group.start;
  for(const line of group.lines){
   assert.ok(!ids.has(line.id));ids.add(line.id);
   assert.ok(line.start>=group.start&&line.end<=group.end&&line.end-line.start>=.2,JSON.stringify({t,q:group.q,id:line.id,start:line.start,end:line.end}));
   assert.ok(line.start>=previous-.001);previous=line.start;
   assert.ok(typeof line.text==='string'&&line.text.trim().length>0);
   assert.ok(!/[\ufffe\ufffd\x00-\x1f]/.test(line.text));
  }
 }
});
