import fs from 'node:fs';
const root=process.argv[2];
const numbers=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
const tens=['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
const say=n=>n<20?numbers[n]:n<100?tens[Math.floor(n/10)]+(n%10?' '+numbers[n%10]:''):n===100?'one hundred':String(n);
export const norm=text=>(text||'').normalize('NFKD').replace(/\p{M}/gu,'').replace(/\b\d{2,3}(?=[a-zA-Z])/g,'').replace(/[’‘]/g,"'").replace(/[^A-Za-z0-9'\s-]/g,' ').replace(/\b(\d{1,3})\b/g,(m)=>say(Number(m))).replace(/[-]+/g,' ').replace(/\s+/g,' ').trim();
export const tokens=str=>norm(str).toLowerCase().split(' ').filter(Boolean);
export function align(group,recognized){
 const expected=[];for(const [index,l] of group.lines.entries()){const ts=tokens(l.text);for(let i=0;i<ts.length;i++)expected.push({token:ts[i],line:index,i,count:ts.length,time:l.start+(l.end-l.start)*(i+.5)/ts.length});}
 const hits=[...(recognized?.results||[])].sort((a,b)=>a.start-b.start||b.end-a.end);
 const options=[];
 for(const [hitIndex,r] of hits.entries()){
  if(r.confidence<.55||!r.words.length)continue;
  let words=r.words.flatMap(w=>tokens(w.text).map(token=>({...w,token})));
  const first=words[0]?.token;
  // Number and response-letter labels are not part of the dictation text.
  const prefix=first==='number'?Math.min(5,words.length-1):group.part<=2&&/^[abcd]$/.test(first)?1:0;
  for(let drop=0;drop<=prefix;drop++){const seq=words.slice(drop);if(!seq.length)continue;
   for(let idx=0;idx+seq.length<=expected.length;idx++){
    if(!seq.every((w,k)=>w.token===expected[idx+k].token))continue;
    const meanConf=seq.reduce((a,w)=>a+w.confidence,0)/seq.length;
    if(meanConf<.64||seq.length<3&&meanConf<.82)continue;
    const delta=Math.abs((seq[0].start+seq.at(-1).end)/2-(expected[idx].time+expected[idx+seq.length-1].time)/2);
    if(delta>(seq.length<3?5:14))continue;
    const score=seq.length*(.85+meanConf)-delta*.06-(drop?0:.002);
    options.push({hitIndex,idx,end:idx+seq.length-1,words:seq,score});
   }
  }
 }
 options.sort((a,b)=>a.hitIndex-b.hitIndex||a.idx-b.idx);
 let best=-1;
 const scores=[],prev=[];
 for(let i=0;i<options.length;i++){
  const o=options[i];scores[i]=o.score;prev[i]=-1;
  for(let j=0;j<i;j++){const p=options[j];if(p.hitIndex<o.hitIndex&&p.end<o.idx&&p.words.at(-1).end<=o.words[0].start+.15&&scores[j]+o.score>scores[i]){scores[i]=scores[j]+o.score;prev[i]=j;}}
  if(best<0||scores[i]>scores[best])best=i;
 }
 const found=group.lines.map(l=>({count:tokens(l.text).length,words:[]}));
 while(best>=0){const o=options[best];o.words.forEach((word,i)=>{const e=expected[o.idx+i];found[e.line].words.push({...word,i:e.i});});best=prev[best];}
 return found.map(f=>{f.words.sort((a,b)=>a.i-b.i);const start=f.words[0],end=f.words.at(-1);const confidence=f.words.length?f.words.reduce((a,w)=>a+w.confidence,0)/f.words.length:0;return{...f,confidence,complete:f.count>0&&f.words.length===f.count&&confidence>=.7,first:start?.i===0,last:end?.i===f.count-1};});
}


/**
 * Apply recognition evidence to the original, user-provided recording.
 * Usage: node scripts/align-listening-2022-words.mjs <audit-directory>
 * audit-directory contains RMS data and the two local SAPI word-timestamp
 * passes (recognized-N.json / recognized-target-N.json). The recognizer
 * operates on only the existing transcript vocabulary. No audio is generated.
 * All text and line IDs stay unchanged.
 */
if(!root)throw new Error('Supply the local recognition audit directory');
const dir=root.replace(/[\\/]$/,'')+'/';
const round=n=>Math.round(n*100)/100;
// Secondary audit of outliers: boundaries below are measured from the
// group's original MP3 start, using its RMS pauses and neighboring
// recognized words. They are not newly synthesized audio or transcripts.
const reviewedPauses={
 '1/44':{4:[24.26,25.78],5:[26.20,28.10]},
 '4/53':{1:[5.60,6.05],2:[6.05,7.56]},
 '4/62':{2:[9.20,10.12],3:[10.54,17.60]},
 '4/68':{2:[8.20,8.68],3:[8.68,13.84],4:[14.30,16.86],5:[17.36,18.02],6:[18.34,19.94]},
 '5/28':{2:[6.04,7.80],3:[9.86,11.88]},
 '5/59':{5:[24.92,28.92],6:[29.26,30.54],7:[30.92,32.68]},
 '5/65':{15:[43.36,44.04]},
 '6/32':{4:[17.82,20.18],5:[20.56,23.84],6:[24.34,26.36],7:[26.70,28.04]},
 '6/50':{5:[23.50,24.66],6:[25.06,31.88]},
 '7/41':{5:[24.28,24.58],6:[24.80,26.54]},
 '7/92':{4:[30.86,36.74],5:[37.18,38.92]},
 '8/50':{4:[14.58,20.80],5:[21.14,22.06]},
 '9/59':{5:[23.14,27.04],6:[27.44,32.78]},
 '10/35':{10:[30.84,32.20]},
};
const stats={lines:0,wordAligned:0,partial:0,estimated:0,anchoredBlocks:0,changedStartOverSecond:0,thirdPassAccepted:0};
for(let t=1;t<=10;t++){
 const p='public/listening/ets-2022/test-'+t+'.json';
 const data=JSON.parse(fs.readFileSync(p));
 if(data.timingVersion>=3){console.log('already aligned',t);continue;}
 const primary=JSON.parse(fs.readFileSync(dir+'recognized-'+t+'.json'));
 const targeted=JSON.parse(fs.readFileSync(dir+'recognized-target-'+t+'.json'));
 const jobs=JSON.parse(fs.readFileSync(dir+'jobs-target-'+t+'.json'));
 if(primary.length!==54||targeted.length!==jobs.length)throw new Error('Incomplete word audit for test '+t);
 const checkFile=dir+'recognized-check-'+t+'.json';
 const checks=fs.existsSync(checkFile)?JSON.parse(fs.readFileSync(checkFile)):[];
 if(checks.length&&checks.length!==JSON.parse(fs.readFileSync(dir+'jobs-check-'+t+'.json')).length)throw new Error('Incomplete third pass for test '+t);
 const {rms,step}=JSON.parse(fs.readFileSync(dir+'rms-'+t+'.json'));
 const frame=x=>Math.max(0,Math.min(rms.length-1,Math.round(x/step)));
 function gaps(a,b,threshold=-48,minimum=.07){
  const ans=[];for(let i=frame(a),stop=frame(b);i<stop;){
   if(rms[i]>threshold){i++;continue;}
   let j=i+1;while(j<stop&&rms[j]<=threshold)j++;
   if((j-i)*step>=minimum)ans.push({a:i*step,b:j*step,d:(j-i)*step});
   i=j;
  }
  return ans;
 }
 // Prefer a near-edge quiet frame without excluding quiet consonants.
 function startPad(value,low){
  const a=Math.max(low,value-.20),pauses=gaps(a,value+.025,-55,.045);
  const last=pauses.at(-1);
  return last?Math.max(a,Math.min(value,last.a+.01)):a;
 }
 function endPad(value,high){
  const b=Math.min(high,value+.15),pauses=gaps(value-.025,b,-55,.045);
  const first=pauses[0];
  return first?Math.min(b,Math.max(value,first.b-.01)):b;
 }
 function voiceBounds(a,b){
  let x=frame(a),y=frame(b);
  while(x<y&&rms[x]<-53)x++;
  while(y>x&&rms[y]<-53)y--;
  return [Math.max(a,x*step),Math.min(b,(y+1)*step)];
 }
 function fitBlock(lines,a,b){
  const n=lines.length,[start,end]=voiceBounds(a,b);
  if(end-start<.15*n)return null;
  const weights=lines.map(l=>Math.max(.65,tokens(l.text).length*.22+(l.text||'').replace(/[^a-z]/gi,'').length*.028));
  const sum=weights.reduce((s,w)=>s+w,0),scale=(end-start)/sum;
  if(n===1)return [{start,end}];
  const pauses=gaps(start+.08,end-.08,-47,.06);
  // Allow local minima only when there are too few actual pauses.
  if(pauses.length<n-1){
   for(let i=frame(start+.18);i<frame(end-.18);i+=5){
    let j=i;for(let k=i-2;k<=i+2;k++)if(rms[k]<rms[j])j=k;
    const x=j*step;
    if(rms[j]<-27&&!pauses.some(p=>x>p.a-.04&&x<p.b+.04))pauses.push({a:x,b:x,d:0,synthetic:true});
   }
  }
  pauses.sort((a,b)=>a.a-b.a);
  const pts=[{a:start,b:start,d:0},...pauses,{a:end,b:end,d:0}],m=pts.length;
  const dp=Array.from({length:n+1},()=>Array(m).fill(Infinity)),prev=Array.from({length:n+1},()=>Array(m).fill(-1));dp[0][0]=0;
  for(let k=1;k<=n;k++)for(let j=k;j<m;j++){
   if((k===n)!==(j===m-1))continue;
   for(let i=k-1;i<j;i++){
    const duration=pts[j].a-pts[i].b;if(duration<.16)continue;
    const ratio=Math.log((duration+.15)/(weights[k-1]*scale+.15));
    const penalty=k===n?0:Math.max(0,.22-pts[j].d)*2+(pts[j].synthetic?.8:0);
    const cost=dp[k-1][i]+ratio*ratio*3+penalty;
    if(cost<dp[k][j]){dp[k][j]=cost;prev[k][j]=i;}
   }
  }
  if(!Number.isFinite(dp[n][m-1]))return null;
  let j=m-1,clips=[];
  for(let k=n;k>0;k--){let i=prev[k][j];clips.unshift({start:pts[i].b,end:pts[j].a});j=i;}
  return clips;
 }
 let counts={wordAligned:0,partial:0,estimated:0};
 for(const g of data.groups){
  const old=g.lines.map(l=>({...l}));
  const evidence=align(g,{results:[...(primary.find(x=>x.q===g.q)?.results||[]),...targeted.filter(x=>Math.floor(x.q/100)===g.q).flatMap(x=>x.results)]});
  const ranges=old.map((line,i)=>{
   const e=evidence[i],first=e.words[0],last=e.words.at(-1);
   if(!first||!last)return null;
   // Both ends are trustworthy only when they are actually represented
   // by timestamped words. Reject a collapsed or extremely short match.
   const len=last.end-first.start;
   if(len<.12||first.start<g.start-.03||last.end>g.end+.03)return null;
   if(e.complete&&len>=Math.min(.18+e.count*.045,.7))return {start:first.start,end:last.end,quality:'word-aligned'};
   if(e.first&&e.last&&e.confidence>=.75)return {start:first.start,end:last.end,quality:'partial'};
   return null;
  });
  // Use verified neighboring utterances as acoustic boundaries for
  // dialogue gaps. Preserve the exam's readout of question numbers
  // outside dialogue and don't pull answer letters into Part 1/2.
  const dialogueEnd=g.part>=3?old.length-3:0;
  for(let i=0;i<dialogueEnd;){
   if(ranges[i]){i++;continue;}
   let j=i+1;while(j<dialogueEnd&&!ranges[j])j++;
   const prev=ranges[i-1],next=ranges[j];
   let a=Math.max(g.start,prev?prev.end:old[i].start-.12);
   let b=Math.min(g.end,next?next.start:old[j-1].end+.12);
   if(b-a>.18*(j-i)&&(prev||next)){
    const fit=fitBlock(old.slice(i,j),a,b);
    if(fit){
     stats.anchoredBlocks++;
     fit.forEach((clip,k)=>{
      const idx=i+k,e=evidence[idx];
      // If an interior or edge match exists, retain its entire spoken
      // word span while keeping the boundaries of the fitted block.
      const first=e.words[0],last=e.words.at(-1);
      if(first&&last&&first.start>=a-.12&&last.end<=b+.12){
       if(e.first&&e.confidence>=.70)clip.start=first.start;
       else clip.start=Math.min(clip.start,first.start);
       if(e.last&&e.confidence>=.70)clip.end=last.end;
       else clip.end=Math.max(clip.end,last.end);
      }
      if(clip.end-clip.start>=.14)ranges[idx]={...clip,quality:e.words.length?'partial':'estimated'};
     });
    }
   }
   i=j;
  }
  for(let i=0;i<old.length;i++){
   const line=old[i],e=evidence[i],first=e.words[0],last=e.words.at(-1);
   if(!ranges[i]){
    // Conservative fallback: retain the old clip; only an independently
    // recognized edge may replace its boundary. Do not grade these as
    // fully checked, and offer expanded playback in the UI.
    let start=line.start,end=line.end;
    if(first&&last&&e.confidence>=.68){
     if(e.first)start=first.start;else start=Math.min(start,first.start-.12);
     if(e.last)end=last.end;else end=Math.max(end,last.end+.12);
    }
    if(end-start<.2){start=line.start;end=line.end;}
    ranges[i]={start,end,quality:e.words.length?'partial':'estimated'};
   }
  }
  for(const [number,[a,b]] of Object.entries(reviewedPauses[t+'/'+g.q]||{})){
   const i=Number(number)-1;
   ranges[i]={start:g.start+a,end:g.start+b,quality:ranges[i].quality==='word-aligned'?'word-aligned':evidence[i].words.length?'partial':'estimated'};
  }
  for(let i=0;i<old.length;i++){
   const r=ranges[i],e=evidence[i],line=g.lines[i],prev=ranges[i-1],next=ranges[i+1];
   let start=startPad(r.start,g.start),end=endPad(r.end,g.end);
   // If a nearby neighbor is timestamped, split a genuine silence.
   // Speech with no pause retains ~0.2 seconds of overlap, not a clipped
   // first word. For uncertain boundaries add a little extra headroom.
   if(r.quality==='estimated'){start=Math.max(g.start,start-.10);end=Math.min(g.end,end+.08);}
   if(prev&&r.start-prev.end>.045)start=Math.max(start,(r.start+prev.end)/2-.035);
   if(next&&next.start-r.end>.045)end=Math.min(end,(r.end+next.start)/2+.035);
   start=round(Math.max(g.start,Math.min(r.start,start)));end=round(Math.min(g.end,Math.max(r.end,end)));
   if(start>=end-.1||start<g.start||end>g.end){start=old[i].start;end=old[i].end;r.quality='estimated';}
   // A conflicting low-confidence fallback must not jump in front of the
   // previous sentence. In such cases keep the validated neighbor fixed.
   if(i&&start<g.lines[i-1].start){start=Math.min(end-.12,g.lines[i-1].start);r.quality='estimated';}
   if(Math.abs(start-old[i].start)>1)stats.changedStartOverSecond++;
   line.start=round(start);line.end=round(end);line.timingQuality=r.quality;
   if(r.quality==='word-aligned'){stats.wordAligned++;counts.wordAligned++;}
   else if(r.quality==='partial'){stats.partial++;counts.partial++;}
   else{stats.estimated++;counts.estimated++;}
   stats.lines++;
  }
  // Third pass: an isolated utterance must match the entire supplied
  // text with strong word-level confidence, plausible duration, and no
  // conflict with its neighbors. Single-word grammar guesses alone are
  // not sufficient to promote an uncertain clip.
  for(let i=0;i<g.lines.length;i++){
   const line=g.lines[i];if(line.timingQuality==='word-aligned'||!line.text)continue;
   const expected=tokens(line.text);if(expected.length<2)continue;
   const check=checks.find(c=>c.q===g.q*100+i+1);
   if(!check)continue;
   const hit=check.results.filter(r=>r.confidence>=.87&&tokens(r.text).join(' ')===expected.join(' ')&&r.words.length>=2).sort((a,b)=>b.confidence-a.confidence)[0];
   if(!hit)continue;
   const words=hit.words,first=words[0],last=words.at(-1),duration=last.end-first.start;
   const mean=words.reduce((s,w)=>s+w.confidence,0)/words.length;
   if(mean<.86||first.confidence<.55||last.confidence<.55||words.filter(w=>w.confidence<.40).length>Math.floor(words.length*.15)||words.slice(1).some((w,j)=>w.start-words[j].end>.85))continue;
   if(duration<Math.max(.24,expected.length*.07)||duration>Math.max(2.3,expected.length*.65+1.3))continue;
   if(first.start<line.start-.40||last.end>line.end+.40||last.end<line.start+.1||first.start>line.end-.1)continue;
   const previous=g.lines[i-1],next=g.lines[i+1];
   const start=round(startPad(first.start,g.start)),end=round(endPad(last.end,g.end));
   if(end-start<.30||previous&&start<previous.start||previous&&previous.end-start>.45||next&&end-next.start>.45||next&&start>next.start)continue;
   if(line.timingQuality==='partial'){stats.partial--;counts.partial--;}else{stats.estimated--;counts.estimated--;}
   line.start=start;line.end=end;line.timingQuality='word-aligned';stats.wordAligned++;counts.wordAligned++;stats.thirdPassAccepted++;
  }
 }
 data.timingVersion=3;
 fs.writeFileSync(p,JSON.stringify(data));
 console.log(t,counts);
}
console.log(stats);
