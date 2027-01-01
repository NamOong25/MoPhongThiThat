import assert from 'node:assert/strict';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, stat, mkdtemp, mkdir, copyFile, unlink, rmdir } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { ets2027Exams } from '../src/ets-2027.js';
import { paperExams } from '../src/paper-exam.js';
import { newAttempt, groupAt, finishAttempt, beginReading } from '../src/session.js';
import { home, historyScreen, resultQuestionBody, examScreen, resultScreen } from '../src/views.js';
import { adminScreen } from '../src/access.js';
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
  const initial=home(all,[],user,false);
  assert.equal((initial.match(/data-action="prepare" data-id="ets-2027-/g)||[]).length,10);
  assert.match(initial,/data-id="2027" aria-pressed="true"/);
  assert.doesNotMatch(initial,/data-action="prepare" data-id="ets-2022-/);
  for (const year of ['2022','2027']) {
    const html=home(all,[],user,false,'grid',year);
    assert.equal((html.match(/data-action="prepare"/g)||[]).length,10);
    assert.equal((html.match(new RegExp('data-action="prepare" data-id="ets-'+year+'-','g'))||[]).length,10);
    assert.match(html,new RegExp('data-id="'+year+'" aria-pressed="true"'));
  }
  const record={id:'old',examId:'ets-2022-test-1',title:'ETS 2022 · Test 1',endedAt:Date.now(),listening:{correct:2,total:100},reading:{correct:3,total:100}};
  assert.doesNotMatch(historyScreen([record],user),/view-solutions/);
});
test('Early exit is available in both phases and retains every unanswered question',()=>{
  for (const exam of [paperExams[0], ets2027Exams[0]]) {
    const account = user;
    const listening = newAttempt(exam, account.username, 1000);
    const reading = beginReading(listening, exam, 2000);
    for (const attempt of [listening, reading]) {
      const isListening = attempt.phase === 'listening';
      const group = isListening ? exam.listening[0] : exam.reading[0];
      const current = { ...attempt, readingPosition: 101 };
      const html = examScreen({ exam, attempt: current, group, seconds: 100, audioStatus: 'playing' });
      assert.match(html, /data-action="confirm-exit"/);
      const q = group.questions[0];
      for (const answers of [{}, { [q.id]: q.correct }]) {
        const store = finishAttempt({ active: { ...current, answers }, history: [] }, exam, 3000, 'exited');
        assert.equal(store.active, null);
        assert.equal(store.history.length, 1);
        const result = store.history[0];
        assert.equal(result.reason, 'exited');
        assert.equal(result.questions.length, 200);
        assert.equal(result.questions.filter(item => item.selected === null).length, 200 - Object.keys(answers).length);
        assert.equal(result.listening.answered + result.reading.answered, Object.keys(answers).length);
        assert.match(historyScreen([result], account), /Thoát sớm/);
        const resultHtml = resultScreen(result, false, account);
        assert.equal((resultHtml.match(/class="result-cell result-blank"/g) || []).length, 200 - Object.keys(answers).length);
      }
    }
  }
});
test('Ivory & Forest history filters and administration statistics use real records', () => {
  const makeResult = (exam, at) => {
    const attempt = newAttempt(exam, user.username, at - 7200000);
    return finishAttempt({ active: attempt, history: [] }, exam, at, 'submitted').history[0];
  };
  const old = makeResult(paperExams[0], 7200000);
  const recent = makeResult(ets2027Exams[0], 14400000);
  const records = [recent, old];
  const all = historyScreen(records, user, '');
  assert.match(all, /history-metric-total/);
  assert.equal((all.match(/data-action="view-result"/g) || []).length, 2);
  const filtered = historyScreen(records, user, '', '2027');
  assert.equal((filtered.match(/data-action="view-result"/g) || []).length, 1);
  assert.match(filtered, /data-action="history-year" data-id="2027" aria-pressed="true"/);
  assert.doesNotMatch(historyScreen(records, user, '', '2022'), /data-action="view-solutions"/);
  assert.match(resultScreen(recent, false, user), /data-action="view-solutions"/);
  const admin = adminScreen({ users: [
    { username: 'sample1', access: 'allowed' },
    { username: 'sample2', access: 'pending' },
    { username: 'sample3', access: 'blocked' },
  ], selected: null, history: [], message: '' });
  assert.match(admin, /admin-summary/);
  assert.match(admin, /Tổng tài khoản<\/span><strong>3<\/strong>/);
  assert.match(admin, /Đã cấp quyền<\/span><strong>1<\/strong>/);
  assert.match(admin, /Chờ duyệt<\/span><strong>1<\/strong>/);
  assert.equal((admin.match(/data-action="access-delete"/g) || []).length, 3);
});
test('Server starts and grades ETS 2027; PDF requires matching submitted attempt and login',async()=>{
  const secret='unit-test-session-secret-'.repeat(3);
  const old={};for(const [key,value] of Object.entries({TOEIC_SESSION_SECRET:secret,UPSTASH_REDIS_REST_URL:'https://redis.test',UPSTASH_REDIS_REST_TOKEN:'fake-test-only'})){old[key]=process.env[key];process.env[key]=value;}
  const originalFetch=globalThis.fetch;const store=new Map([['toeic:accounts:v1:users|'+user.username,'allowed']]);
  globalThis.fetch=async (_url,options)=>{
    const [command,key,field,value]=JSON.parse(options.body); const combined=key+'|'+field;
    if(command==='HGET')return {ok:true,json:async()=>({result:store.get(combined)??null})};
    if(command==='HSET'){store.set(combined,value);return {ok:true,json:async()=>({result:1})};}
    if(command==='HSETNX'){if(!store.has(combined))store.set(combined,value);return {ok:true,json:async()=>({result:1})};}
    if(command==='HGETALL')return {ok:true,json:async()=>({result:[...store].filter(([k])=>k.startsWith(key+'|')).flatMap(([k,v])=>[k.slice(key.length+1),v])})};
    if(command==='EVAL'){
      const [,script,count,...params]=JSON.parse(options.body);
      const [usersKey,historyKey,revisionsKey]=params.slice(0,count);
      const [name,revision,id,result]=params.slice(count);
      const userKey=usersKey+'|'+name, revisionKey=revisionsKey+'|'+name;
      let saved=0;
      if(script.includes('HDEL')){
        if(store.delete(userKey)){
          for(const k of store.keys())if(k.startsWith(historyKey+'|'))store.delete(k);
          store.set(revisionKey,revision);saved=1;
        }
      }else if(script.includes('HSETNX')){
        if(store.has(userKey)&&(store.get(revisionKey)??'')===revision){
          const k=historyKey+'|'+id;if(!store.has(k))store.set(k,result);saved=1;
        }
      }else if(script.includes('INCR'))saved=1;
      else throw new Error('Unexpected mock script');
      return {ok:true,json:async()=>({result:saved})};
    }
    throw new Error('Unexpected mock command '+command);
  };
  const token=(username,role='user')=>{const claims=Buffer.from(JSON.stringify({type:'session',username,role,expires:Date.now()+3600000})).toString('base64url');return claims+'.'+createHmac('sha256',secret).update(claims).digest('base64url');};
  const call=async (handler,request)=>{const response={statusCode:0,headers:{},setHeader(k,v){this.headers[k]=v;},end(body){this.body=body;}};await handler(request,response);return response;};
  const headers={'content-type':'application/json',cookie:'toeic_session='+token(user.username)};
  const post=(body,otherHeaders=headers)=>call(access,{method:'POST',headers:otherHeaders,body});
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
    for (const testExam of [paperExams[0], ets2027Exams[0]]) {
      for (const answers of [{}, { 1: testExam.listeningQuestions[0].correct, 101: testExam.readingQuestions[0].correct }]) {
        const startedEarly = await post({action:'start', examId:testExam.id});
        assert.equal(startedEarly.statusCode,200);
        const issued = JSON.parse(startedEarly.body);
        assert.equal((await post({ action:'finish', ticket:issued.ticket, answers, reason:'exited' })).statusCode,200);
        const saved = JSON.parse(store.get('toeic:accounts:v1:history:'+user.username+'|'+issued.id));
        assert.equal(saved.reason,'exited');
        assert.equal(saved.questions.length,200);
        assert.equal(saved.questions.filter(question => question.selected === null).length,200-Object.keys(answers).length);
        assert.equal(saved.listening.correct+saved.reading.correct,Object.keys(answers).length);
      }
    }
    const adminHeaders={...headers,cookie:'toeic_session='+token('admin','admin')};
    const otherRecordKey='toeic:accounts:v1:history:another|'+id;
    store.set(otherRecordKey,JSON.stringify(stored));
    assert.equal((await post({action:'delete-user',username:user.username})).statusCode,403);
    assert.equal((await post({action:'delete-user',username:user.username},{'content-type':'application/json'})).statusCode,401);
    assert.equal((await post({action:'delete-user',username:'admin'},adminHeaders)).statusCode,400);
    const deleted=await post({action:'delete-user',username:user.username},adminHeaders);
    assert.equal(deleted.statusCode,200);
    assert.deepEqual(JSON.parse(deleted.body).users,[{username:'another',access:'allowed'}]);
    assert.ok(store.has(otherRecordKey));
    assert.ok(![...store.keys()].some(k=>k.startsWith('toeic:accounts:v1:history:'+user.username+'|')));
    assert.equal((await post({action:'delete-user',username:user.username},adminHeaders)).statusCode,404);
    assert.deepEqual(JSON.parse((await post({action:'status'})).body),{account:null});
    for(const body of [{action:'history'},{action:'start',examId:exam.id},{action:'finish',ticket,answers}])assert.equal((await post(body)).statusCode,401);
    assert.equal((await get(id,'part7')).statusCode,401);
    assert.deepEqual(JSON.parse((await post({action:'user-history',username:user.username},adminHeaders)).body).history,[]);
    const relogin=await post({action:'login',username:user.username},{'content-type':'application/json'});
    assert.equal(relogin.statusCode,200);
    const {account}=JSON.parse(relogin.body);assert.equal(account.allowed,false);assert.ok(account.revision);
    const newHeaders={...headers,cookie:relogin.headers['Set-Cookie'].split(';')[0]};
    assert.equal((await post({action:'start',examId:exam.id},newHeaders)).statusCode,403);
    assert.equal((await post({action:'set-access',username:user.username,allowed:true},adminHeaders)).statusCode,200);
    assert.equal((await post({action:'finish',ticket,answers},newHeaders)).statusCode,403);
    assert.equal((await post({action:'start',examId:exam.id})).statusCode,401);
    assert.equal((await get(id,'part7',newHeaders)).statusCode,404);
    assert.deepEqual(JSON.parse((await post({action:'history'},newHeaders)).body).history,[]);
    const newStart=await post({action:'start',examId:exam.id},newHeaders);assert.equal(newStart.statusCode,200);
    assert.equal((await post({action:'finish',ticket:JSON.parse(newStart.body).ticket,answers},newHeaders)).statusCode,200);
  }finally{globalThis.fetch=originalFetch;for(const [key,value] of Object.entries(old)){if(value===undefined)delete process.env[key];else process.env[key]=value;}}
});

test('Local account deletion clears history and prevents stale result writes',async()=>{
  // Run against an isolated copy, never the real local account file.
  const dir=await mkdtemp(join(tmpdir(),'toeic-account-test-'));
  const moduleDir=join(dir,'server');await mkdir(moduleDir);
  const path=join(moduleDir,'account-data.mjs');
  await copyFile(new URL('../server/account-data.js',import.meta.url),path);
  const old={};for(const key of ['UPSTASH_REDIS_REST_URL','UPSTASH_REDIS_REST_TOKEN','VERCEL']){old[key]=process.env[key];delete process.env[key];}
  try{
    const {accountData}=await import(pathToFileURL(path));const db=accountData();
    await db.set('users','example','allowed');await db.set('users','other','pending');
    assert.equal(await db.saveResult('example','','attempt','result'),1);
    assert.equal(await db.deleteUser('example','new-revision'),1);
    assert.equal(await db.get('users','example'),null);assert.deepEqual(await db.entries('history:example'),[]);
    assert.equal(await db.get('users','other'),'pending');assert.equal(await db.get('revisions','example'),'new-revision');
    assert.equal(await db.saveResult('example','','attempt','result'),0);
    await db.set('users','example','allowed');
    assert.equal(await db.saveResult('example','','attempt','result'),0);
    assert.equal(await db.saveResult('example','new-revision','new-attempt','new-result'),1);
    assert.deepEqual(await db.entries('history:example'),[['new-attempt','new-result']]);
  }finally{
    for(const [key,value] of Object.entries(old)){if(value===undefined)delete process.env[key];else process.env[key]=value;}
    for(const file of [join(dir,'.local-accounts.json'),join(dir,'.local-accounts.json.tmp'),path])await unlink(file).catch(error=>{if(error.code!=='ENOENT')throw error;});
    await rmdir(moduleDir);await rmdir(dir);
  }
});
