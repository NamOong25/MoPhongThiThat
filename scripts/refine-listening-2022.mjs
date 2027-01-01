import fs from 'node:fs';
import path from 'node:path';

// Refine 2022 dictation clips using the original audio's 20 ms RMS samples.
// Usage: node scripts/refine-listening-2022.mjs <rms-directory>
// The input directory contains rms-1.json ... rms-10.json (step, rms, duration).
// Keep line IDs, text, group bounds and existing progress unchanged.
const root = process.argv[2];
if (!root) throw new Error('Provide the directory containing the decoded RMS samples.');
const source = 'public/listening/ets-2022';
const round = value => Math.round(value * 100) / 100;
const max = (a, b) => Math.max(a,b);
const min = (a, b) => Math.min(a,b);
const stats = {lines:0, realigned:0, padded:0, risky:0};
for(let test=1;test<=10;test++){
  const filename=path.join(source,'test-'+test+'.json');
  const data=JSON.parse(fs.readFileSync(filename,'utf8'));
  if(data.timingVersion>=2){console.log('Already refined',test);continue;}
  const {rms,step}=JSON.parse(fs.readFileSync(path.join(root,'rms-'+test+'.json'),'utf8'));
  const frame=t=>Math.round(t/step);
  const peak=(a,b)=>Math.max(-150,...rms.slice(max(0,frame(a)),min(rms.length,frame(b))));
  function pauses(a,b,threshold=-48,minDuration=.08){
    const result=[];
    for(let i=max(0,frame(a)),end=min(rms.length,frame(b));i<end;){
      if(rms[i]>threshold){i++;continue;}
      let j=i+1;while(j<end&&rms[j]<=threshold)j++;
      if((j-i)*step>=minDuration)result.push({a:i*step,b:j*step,d:(j-i)*step});
      i=j;
    }
    return result;
  }
  // Transcript length is a guide, not a speech recognition result. Short
  // replies need a nonzero duration, even when they contain only one word.
  const weight = line => {
    const words=(line.text||'').replace(/\b\d{2,3}(?=[A-Za-z])/g,'').match(/[A-Za-z0-9]+(?:['’][A-Za-z]+)?/g)||[];
    return max(.55,words.length*.19+words.join('').length*.035+.18);
  };
  function realign(g){
    if(g.part<3)return;
    const lines=g.lines.slice(0,-3);
    if(lines.length<3||lines.some(l=>!l.text))return;
    const start=lines[0].start,end=lines.at(-1).end;
    const weights=lines.map(weight),sum=weights.reduce((a,b)=>a+b,0);
    const factor=(end-start)/sum;
    const lengthCost=(len,i)=>Math.pow(Math.log((len+.12)/(weights[i]*factor+.12)),2);
    const oldScore=lines.reduce((s,l,i)=>s+lengthCost(l.end-l.start,i),0);
    const severe=lines.some((l,i)=>weights[i]*factor>1.15 && l.end-l.start<weights[i]*factor*.60);
    const activeCut=lines.slice(1).some(l=>peak(l.start-.08,l.start)>-42);
    if(!severe&&!activeCut)return;
    stats.risky++;
    // Only realign groups with strong signs of a timing mismatch. Allow
    // short pauses but give long pauses and consistent speaking rate priority.
    const candidates=pauses(start+.08,end-.08,-48,.06);
    // Very short neighboring replies may have no digital silence between
    // them. Consider local energy minima, with a penalty for these less
    // reliable boundaries, only in groups with severe duration mismatch.
    if(severe){
      for(let i=frame(start+.18);i<frame(end-.18);i+=5){
        let j=i;for(let k=i-2;k<=i+2;k++)if(rms[k]<rms[j])j=k;
        const x=j*step;
        if(rms[j]>-25||candidates.some(p=>x>=p.a-.05&&x<=p.b+.05))continue;
        candidates.push({a:x,b:x,d:0,synthetic:true,energy:rms[j]});
      }
      candidates.sort((a,b)=>a.a-b.a);
    }
    const points=[{a:start,b:start,d:0},...candidates,{a:end,b:end,d:0}];
    const n=lines.length,m=points.length;
    if(m<n+1)return;
    const costs=Array.from({length:n+1},()=>Array(m).fill(Infinity));
    const back=Array.from({length:n+1},()=>Array(m).fill(-1));costs[0][0]=0;
    for(let k=1;k<=n;k++)for(let j=k;j<m;j++){
      if((k===n)!==(j===m-1))continue;
      for(let i=k-1;i<j;i++){
        const len=points[j].a-points[i].b;if(len<.18)continue;
        const penalty=k===n?0:Math.max(0,.20-points[j].d)*1.5+(points[j].synthetic?(points[j].energy<-40?.48:points[j].energy<-32?.90:1.6):0);
        const c=costs[k-1][i]+lengthCost(len,k-1)*3+penalty;
        if(c<costs[k][j]){costs[k][j]=c;back[k][j]=i;}
      }
    }
    if(!Number.isFinite(costs[n][m-1]))return;
    let j=m-1,clips=[];
    for(let k=n;k>0;k--){let i=back[k][j];clips.unshift({start:points[i].b,end:points[j].a});j=i;}
    const newScore=clips.reduce((s,l,i)=>s+lengthCost(l.end-l.start,i),0);
    // Avoid changing a usable alignment for a marginal mathematical benefit.
    if(newScore>oldScore*.82 && !(activeCut&&newScore<oldScore*1.03))return;
    lines.forEach((l,i)=>Object.assign(l,clips[i]));
    stats.realigned++;
    console.log('Realigned',test,g.q,oldScore.toFixed(2),'->',newScore.toFixed(2));
  }

  for(const group of data.groups){
    realign(group);
    const originals=group.lines.map(l=>({...l}));
    group.lines.forEach((line,i)=>{
      const original=originals[i];
      const prev=originals[i-1],next=originals[i+1];
      // Start earlier to preserve quiet consonants and give the listener
      // a lead-in. Where two utterances are close, split the silence
      // between them. Where no pause was found, permit slight overlap:
      // it is safer to hear a short tail than omit the first sound.
      const before=pauses(max(group.start,original.start-.55),min(original.end,original.start+.08),-52,.075);
      const after=pauses(max(original.start,original.end-.08),min(group.end,original.end+.40),-52,.075);
      let start=original.start-.26,end=original.end+.16;
      if(before.length){
        const gap=before.at(-1);
        const safe=gap.a+.015;
        start=max(start,safe);
        if(gap.b-original.start>.06)start=min(start,original.start-.08);
      }
      if(after.length){
        const gap=after[0];
        end=min(end,gap.b-.015);
      }
      if(prev && original.start-prev.end>=.06)start=max(start,(prev.end+original.start)/2-.035);
      if(next && next.start-original.end>=.06)end=min(end,(original.end+next.start)/2+.035);
      // At a synthetic cut in active sound, use additional headroom,
      // never drop part of an existing clip.
      if(peak(original.start-.08,original.start)>-42)start=min(start,original.start-.34);
      line.start=round(max(group.start,min(original.start,start)));
      line.end=round(min(group.end,max(original.end,end)));
      if(line.start<original.start-.001||line.end>original.end+.001)stats.padded++;
      stats.lines++;
    });
  }
  // Turning the manifest into version 2 is explicit; no answer text or IDs
  // are modified and no MP3 file is duplicated or recompressed.
  data.timingVersion=2;
  fs.writeFileSync(filename,JSON.stringify(data));
}
console.log(stats);
