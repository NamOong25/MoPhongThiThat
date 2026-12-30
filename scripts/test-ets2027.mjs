import assert from 'node:assert/strict';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { test } from 'node:test';
import { ets2027Exams } from '../src/ets-2027.js';
import { paperExams } from '../src/paper-exam.js';
import { newAttempt, groupAt, finishAttempt, beginReading } from '../src/session.js';
import { home, historyScreen, resultQuestionBody, examScreen } from '../src/views.js';
import access from '../api/access.js';
import solution from '../api/solution.js';

const user = { username: 'verify-2027', role: 'user', allowed: true };
const parts = [6,25,39,30,30,16,54];
const local = p => new URL('../public' + p, import.meta.url);
for (const exam of ets2027Exams) {
  test(exam.title + ': 200 questions, audio, scans, timing, grading and PDFs', async () => {
    const all = [...exam.listeningQuestions, ...exam.readingQuestions];
    assert.deepEqual(all.map(q => q.id), Array.from({length:200},(_,i)=>i+1));
    assert.deepEqual(parts.map((_,i)=>all.filter(q => q.part === i+1).length), parts);
    assert.equal(exam.listening.length,54);
    assert.equal(exam.readingSeconds,4500);
    const hash = createHash('sha256'); for await (const chunk of createReadStream(local(exam.audio))) hash.update(chunk);
    assert.equal(hash.digest('hex'),exam.media.audio.hash);
    assert.equal((await stat(local(exam.audio))).size,exam.media.audio.size);
    let end = 0;
    for (const group of exam.listening) {
      assert.ok(group.start >= end && group.end > group.start && group.end <= exam.audioDuration + .001);
      assert.equal(groupAt(exam.listening, group.start),group);
      end=group.end;
    }
    assert.equal(groupAt(exam.listening,0),null);
    const urls = [...all.filter(q=>q.id>=32).map(q=>q.scan), ...exam.listening.filter(g=>g.part===1 || [62,65,68,95,98].includes(g.questions[0].id)).map(g=>g.image),...exam.reading.filter(g=>g.part>=6).flatMap(g=>{assert.ok(g.passages.length);return g.passages.map(p=>p.image);})];
    for (const url of urls) {
      assert.ok(url);
      const data=await readFile(local(url)); assert.equal(data.toString('ascii',8,12),'WEBP');
    }
    for (const q of all) assert.ok(q.correct>=0 && q.correct<q.options.length);
    const attempt=newAttempt(exam,user.username,1000);
    const reading=beginReading(attempt,exam,2000);
    assert.equal(reading.deadline,4502000);
    const {history:[result]}=finishAttempt({active:{...reading,answers:Object.fromEntries(all.map(q=>[q.id,q.correct]))},history:[]},exam,4502000,'submitted');
    assert.equal(result.listening.correct,100);assert.equal(result.reading.correct,100);
    assert.match(resultQuestionBody(result,175,exam),/scan-question/);
    assert.match(historyScreen([result],user),/data-action="view-solutions"/);
    const group=exam.reading.find(g=>g.part===6);
    const screen=examScreen({exam,attempt:{...reading,readingPosition:131},group,seconds:4500,audioStatus:'playing',readingReview:false});
    assert.match(screen,/scan-question/); assert.match(screen,/passage-original/);
    for (const part of ['listening','part5','part6','part7']) {
      const pdf=await readFile(new URL('../solution-files/ets-2027/test-'+exam.id.split('-').at(-1)+'/'+part+'.pdf',import.meta.url));
      assert.equal(pdf.toString('ascii',0,5),'%PDF-');
      assert.ok(pdf.length<4_000_000);
    }
  });
}
test('Edition switch shows ten exams, history keeps 2022 separate',()=>{
  const all=[...paperExams,...ets2027Exams];
  for (const year of ['2022','2027']) {
    const html=home(all,[],user,false,'grid',year);
    assert.equal((html.match(/data-action="prepare"/g)||[]).length,10);
    assert.equal((html.match(new RegExp('data-action="prepare" data-id="ets-'+year+'-','g'))||[]).length,10);
    assert.match(html,new RegExp('data-id="'+year+'" aria-pressed="true"'));
  }
  const record={id:'old',examId:'ets-2022-test-1',title:'ETS 2022 · Test 1',endedAt:Date.now(),listening:{correct:2,total:100},reading:{correct:3,total:100}};
  assert.doesNotMatch(historyScreen([record],user),/view-solutions/);
});
test('Server starts and grades ETS 2027; PDF requires matching submitted attempt and login',async()=>{
  const secret='unit-test-session-secret-'.repeat(3);
  const old={};for(const [key,value] of Object.entries({TOEIC_SESSION_SECRET:secret,UPSTASH_REDIS_REST_URL:'https://redis.test',UPSTASH_REDIS_REST_TOKEN:'fake-test-only'})){old[key]=process.env[key];process.env[key]=value;}
  const originalFetch=globalThis.fetch;const store=new Map([['toeic:accounts:v1:users|'+user.username,'allowed']]);
  globalThis.fetch=async (_url,options)=>{
    const [command,key,field,value]=JSON.parse(options.body); const combined=key+'|'+field;
    if(command==='HGET')return {ok:true,json:async()=>({result:store.get(combined)??null})};
    if(command==='HSETNX'){if(!store.has(combined))store.set(combined,value);return {ok:true,json:async()=>({result:1})};}
    throw new Error('Unexpected mock command '+command);
  };
  const token=(username)=>{const claims=Buffer.from(JSON.stringify({type:'session',username,role:'user',expires:Date.now()+3600000})).toString('base64url');return claims+'.'+createHmac('sha256',secret).update(claims).digest('base64url');};
  const call=async (handler,request)=>{const response={statusCode:0,headers:{},setHeader(k,v){this.headers[k]=v;},end(body){this.body=body;}};await handler(request,response);return response;};
  const headers={'content-type':'application/json',cookie:'toeic_session='+token(user.username)};
  const post=body=>call(access,{method:'POST',headers,body});
  const get=(attempt,part,otherHeaders=headers)=>call(solution,{method:'GET',headers:otherHeaders,url:'/api/solution?attempt='+attempt+'&part='+part});
  try{
    const exam=ets2027Exams[9];
    const started=await post({action:'start',examId:exam.id});assert.equal(started.statusCode,200);
    const {id,ticket}=JSON.parse(started.body);
    assert.equal((await get(id,'part7')).statusCode,404);
    assert.equal((await get(id,'part7',{})).statusCode,401);
    const answers=Object.fromEntries([...exam.listeningQuestions,...exam.readingQuestions].map(q=>[q.id,q.correct]));
    assert.equal((await post({action:'finish',ticket,answers,reason:'submitted'})).statusCode,200);
    const stored=JSON.parse(store.get('toeic:accounts:v1:history:'+user.username+'|'+id));assert.equal(stored.listening.correct,100);assert.equal(stored.reading.correct,100);
    for(const part of ['listening','part5','part6','part7']){const pdf=await get(id,part);assert.equal(pdf.statusCode,200);assert.equal(pdf.headers['Content-Type'],'application/pdf');assert.equal(pdf.body.toString('ascii',0,5),'%PDF-');}
    assert.equal((await get(randomUUID(),'part7')).statusCode,404);
    assert.equal((await get(id,'../part7')).statusCode,400);
    store.set('toeic:accounts:v1:users|another','allowed');
    assert.equal((await get(id,'part7',{cookie:'toeic_session='+token('another')})).statusCode,404);
  }finally{globalThis.fetch=originalFetch;for(const [key,value] of Object.entries(old)){if(value===undefined)delete process.env[key];else process.env[key]=value;}}
});
