import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { checkDictation } from '../src/practice.js';
import { frameRange, decodeGroup, createClipPlayer } from '../src/practice-audio.js';
import { gapsFor } from '../src/practice-gaps.js';
import { ets2027Exams } from '../src/ets-2027.js';
import { listeningTiming } from '../src/listening-timing.js';

test('Dictation ignores case, punctuation and apostrophes; does not grade missing transcripts',()=>{
 assert.equal(checkDictation("  HE'S parking a truck! ", "He's parking a truck."),'correct');
 assert.equal(checkDictation("He’s parking a truck.", "He's parking a truck."),'correct');
 assert.equal(checkDictation("He's parking a car.", "He's parking a truck."),'wrong');
 assert.equal(checkDictation('','Hello.'),'blank');
 assert.equal(checkDictation('Hello',null),'blank');
});
test('Cloze preserves punctuation, spacing, and stable answers across sessions',()=>{
 const sentence = "He's parking a truck.";
 assert.deepEqual(gapsFor(sentence).map(g=>g.answer),['parking']);
 assert.deepEqual(gapsFor("Yes." ).map(g=>g.answer),['Yes']);
 const long = "We're replacing all of our bikes, and it'll take a few days to get them ready to ride.";
 const gaps = gapsFor(long);
 assert.deepEqual(gaps,gapsFor(long));
 assert.ok(gaps.length>1 && gaps.length<=4);
 assert.ok(gaps.every((gap,i)=>!i || gap.position>gaps[i-1].position+1));
});

for (const year of [2022,2027]) test('ETS '+year+' range decoder also handles a full-file response and refuses incorrect byte ranges',async t=>{
 const group = {start:0,end:1};
 const {start,end,duration} = frameRange(year,1,group);
 const file = new Uint8Array(end+100);
 file.set([255,251,144],start);
 const context = {async decodeAudioData(data){
  assert.equal(data.byteLength,end-start+1);
  assert.deepEqual([...new Uint8Array(data,0,3)],[255,251,144]);
  return {duration};
 }};
 const get = t.mock.method(globalThis,'fetch',async()=>new Response(file));
 assert.equal((await decodeGroup(context,year,1,group)).origin,0);
 assert.equal(get.mock.calls[0].arguments[0],year===2022?'/local-exam/test-1.mp3':'/ets-2027/test-1/listening.mp3');
 assert.equal(get.mock.calls[0].arguments[1].headers.Range,'bytes='+start+'-'+end);
 get.mock.mockImplementation(async()=>new Response(file,{status:206,headers:{'Content-Range':'bytes 0-99/999'}}));
 await assert.rejects(decodeGroup(context,year,1,group),/Unexpected MP3 response/);
});

test('Switching ETS years invalidates the cached audio even for the same test and group',async t=>{
 const group = {q:1,start:5,end:10};
 const clip = {start:6,end:7};
 const requests = [];
 t.mock.method(globalThis,'fetch',async (url,{headers})=>{
  requests.push(url);
  const [start,end] = headers.Range.slice(6).split('-').map(Number);
  const file = new Uint8Array(end-start+1);
  file.set([255,251,144]);
  return new Response(file,{status:206,headers:{'Content-Range':`bytes ${start}-${end}/*`}});
 });
 const original = globalThis.AudioContext;
 t.after(()=>{if(original)globalThis.AudioContext=original;else delete globalThis.AudioContext;});
 globalThis.AudioContext = class {
  currentTime=0;
  resume() {}
  decodeAudioData(data) {return {duration:data.byteLength/417*1152/44100};}
  createBufferSource() {return {connect:node=>node, start(){}, stop(){}, disconnect(){}};}
  createGain() {return {connect(){},disconnect(){},gain:{setValueAtTime(){},linearRampToValueAtTime(){}}};}
 };
 const player = createClipPlayer();
 for (const year of [2022,2022,2027,2027,2022]) {
  await player.play(year,1,group,clip,new AbortController().signal,()=>{});
  player.stop();
 }
 assert.deepEqual(requests,['/local-exam/test-1.mp3','/ets-2027/test-1/listening.mp3','/local-exam/test-1.mp3']);
});

for (const year of [2022,2027]) for(let t=1;t<=10;t++)test('Listening practice ETS '+year+' Test '+t+' covers each listening group and playable time range',async()=>{
 const data=JSON.parse(await readFile(new URL('../public/listening/ets-'+year+'/test-'+t+'.json',import.meta.url),'utf8'));
 assert.equal(data.year ?? 2022,year);
 assert.equal(data.test,t);
 assert.equal(data.timingVersion,4);
 const file = year===2022 ? 'local-exam/test-'+t+'.mp3' : 'ets-2027/test-'+t+'/listening.mp3';
 const mp3 = await readFile(new URL('../public/'+file,import.meta.url));
 const track = frameRange(year,t,{start:0,end:3600});
 assert.equal(track.end+1,mp3.length-128);
 for(let i=track.start; i<track.end; i+=417){
  if(mp3.readUIntBE(i,3)!==0xfffb90) assert.fail('Unexpected MPEG header at '+i);
 }
 assert.equal(data.groups.length,54);
 if (year===2022) {
  assert.deepEqual(data.groups.map(g=>[g.q,g.start,g.end]),listeningTiming['ets-2022-test-'+t].windows);
 } else {
  const exam=ets2027Exams[t-1];
  assert.deepEqual(data.groups.map(g=>g.q),exam.listening.map(g=>g.questions[0].id));
  for (const [i,group] of data.groups.entries()) {
   const source=exam.listening[i];
   assert.ok(Math.abs(group.start-source.start)<.011&&Math.abs(group.end-source.end)<.011);
   assert.equal(group.part,source.part);
   assert.equal(group.last,source.questions.at(-1).id);
  }
 }
 assert.deepEqual([1,2,3,4].map(p=>data.groups.filter(g=>g.part===p).length),[6,25,13,10]);
 const ids=new Set();
 let checked=0,total=0;
 for(const group of data.groups){
  assert.ok(group.lines.length>=4);
  if(group.part<3) assert.equal(group.lines.length,4);
  else assert.deepEqual(group.lines.slice(-3).map(l=>l.label),[0,1,2].map(i=>'Câu hỏi '+(group.q+i)));
  const range=frameRange(year,t,group);
  assert.ok(range.origin <= group.start-.35 && range.origin+range.duration >= group.end);
  assert.ok(range.end-range.start < 2_000_000);
  let previous=group.start;
  let previousEnd=group.start;
  for(const line of group.lines){
   assert.ok(!ids.has(line.id));ids.add(line.id);
   assert.ok(line.start>=group.start&&line.end<=group.end&&line.start<line.end);
   assert.ok(line.start>=previous-.001,`Test ${t}, ${line.id}: starts must be ordered`);
   assert.ok(line.end-line.start>=.50,`Test ${t}, ${line.id}: clip too short`);
   assert.ok(previousEnd-line.start<=.18,`Test ${t}, ${line.id}: excessive overlap`);
   assert.ok(['pause-aligned','partial'].includes(line.timingQuality));
   total++;if(line.timingQuality==='pause-aligned')checked++;
   previous=line.start;
   previousEnd=line.end;
   assert.ok(typeof line.text==='string'&&line.text.trim().length>0);
   assert.ok(!/[\ufffe\ufffd\x00-\x1f]/.test(line.text));
   const gaps=gapsFor(line.text);
   assert.ok(gaps.length>=1&&gaps.length<=4);
   for(const gap of gaps){
    assert.equal(line.text.slice(gap.index,gap.index+gap.answer.length),gap.answer);
    assert.equal(checkDictation(gap.answer,gap.answer),'correct');
   }
  }
 }
 assert.ok(checked/total>=.97,`Test ${t}: too few clips bounded by pauses`);
});

test('ETS 2027 keeps the unnumbered announcement and the final dialogue turns before questions',async()=>{
 const group = async (t,q) => {
  const path = new URL('../public/listening/ets-2027/test-'+t+'.json',import.meta.url);
  return JSON.parse(await readFile(path,'utf8')).groups.find(g=>g.q===q);
 };
 const train = await group(6,71);
 assert.equal(train.lines[0].text,'Attention.');
 assert.ok(train.lines[0].start-train.start<.2);
 assert.ok(train.lines[0].end-train.start>1.1);
 const appointment = await group(6,65), supplies = await group(10,44);
 assert.match(appointment.lines.at(-5).text,/Main Street/);
 assert.match(appointment.lines.at(-4).text,/meeting confirmation/);
 assert.match(supplies.lines.at(-5).text,/OK, good/);
 assert.match(supplies.lines.at(-4).text,/disposable gloves/);
});
