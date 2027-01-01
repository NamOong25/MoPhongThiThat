import { header, escape } from './views.js';
import { icon } from './icons.js';

const partNames = ['Mô tả hình ảnh', 'Hỏi đáp', 'Hội thoại', 'Bài nói'];
const clean = text => String(text ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’‘`]/g, "'").replace(/[^a-z0-9']/g, ' ').replace(/\s+/g, ' ').trim();
export function checkDictation(input, expected) {
  const normalize = value => clean(value).replace(/'/g, '');
  if (!expected) return 'blank';
  const actual = normalize(input);
  return actual ? actual === normalize(expected) ? 'correct' : 'wrong' : 'blank';
}

export function createListeningPractice({ render }) {
  let owner, year = 2027, test = 1, part = 1, groupId = 1, groups = [], loading = false, error = '', generation = 0;
  let saved = {}, revealed = new Set(), onlyWrong = false;
  let audio, playing, frame, timeListener, playbackRequest, playbackGeneration = 0;
  const storageKey = () => `toeic-listening-practice:v1:${owner}`;
  const key = line => year === 2022 ? `${test}:${line.id}` : `${year}:${test}:${line.id}`;
  const state = line => saved[key(line)] || {};
  const status = line => state(line).status || 'blank';
  const save = () => { try { localStorage.setItem(storageKey(), JSON.stringify(saved)); } catch {} };
  function stop() {
    ++playbackGeneration;
    playbackRequest?.abort();
    playbackRequest = undefined;
    cancelAnimationFrame(frame);
    if (audio && timeListener) audio.removeEventListener('timeupdate', timeListener);
    timeListener = undefined;
    audio?.pause();
    playing = undefined;
  }
  function reset(account) {
    stop();
    const next = `${account?.username ?? 'anonymous'}:${account?.revision ?? ''}`;
    if (owner === next) return;
    owner = next; year = 2027; test = 1; part = 1; groupId = 1; groups = []; revealed.clear(); onlyWrong = false; error = '';
    ++generation; loading = false;
    try { saved = JSON.parse(localStorage.getItem(storageKey()) || '{}') || {}; } catch { saved = {}; }
  }
  async function load(number = test, edition = year) {
    stop();
    if (![2022, 2027].includes(edition) || !Number.isInteger(number) || number < 1 || number > 10) return;
    year = edition; test = number; groups = []; groupId = [1,7,32,71][part-1]; loading = true; error = ''; revealed.clear(); onlyWrong = false;
    const nonce = ++generation;
    render();
    try {
      const response = await fetch(`/listening/ets-${edition}/test-${number}.json`);
      if (!response.ok) throw new Error('Chưa tải được dữ liệu ôn Listening.');
      const data = await response.json();
      if (data.test !== number || (data.year ?? 2022) !== edition || !Array.isArray(data.groups) || !data.groups.length) throw new Error('Dữ liệu ôn Listening không hợp lệ.');
      if (nonce !== generation) return;
      groups = data.groups;
    } catch (e) { if (nonce === generation) error = e.message; }
    finally { if (nonce === generation) { loading = false; render(); } }
  }
  const selectedGroup = () => groups.find(group => group.q === groupId && group.part === part);
  const lineFor = id => selectedGroup()?.lines.find(line => line.id === id);
  const label = group => group.q === group.last ? `Câu ${group.q}` : `Câu ${group.q}–${group.last}`;
  const progress = lines => lines.reduce((s, l) => (s[status(l)]++, s), { correct:0, wrong:0, blank:0 });

  function paintPlayback() {
    document.querySelectorAll('[data-action="practice-play"], [data-action="practice-play-group"], [data-action="practice-play-expanded"]').forEach(button => {
      const active = button.dataset.id === playing;
      button.setAttribute('aria-pressed', String(active));
      button.innerHTML = `${icon(active ? 'pause' : 'play', 17)}${active ? 'Dừng' : button.dataset.action === 'practice-play-group' ? 'Nghe cả nhóm' : button.dataset.action === 'practice-play-expanded' ? 'Nghe rộng' : 'Play'}`;
    });
  }
  // A new MP3 (or an unbuffered range) can still be seeking when Play is
  // pressed. Wait for the exact requested position before starting audio.
  function waitForMedia(player, event, signal, ready) {
    if (signal.aborted) return Promise.reject(new Error('Playback cancelled'));
    if (player.error) return Promise.reject(player.error);
    if (ready()) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const clear = () => {
        clearTimeout(timer);
        player.removeEventListener(event, onReady);
        player.removeEventListener('error', onError);
        signal.removeEventListener('abort', onAbort);
      };
      const onReady = () => { if (ready()) { clear(); resolve(); } };
      const onError = () => { clear(); reject(player.error || new Error('Audio unavailable')); };
      const onAbort = () => { clear(); reject(new Error('Playback cancelled')); };
      const timer = setTimeout(() => { clear(); reject(new Error('Audio seek timed out')); }, 20000);
      player.addEventListener(event, onReady);
      player.addEventListener('error', onError);
      signal.addEventListener('abort', onAbort, { once: true });
      onReady();
    });
  }
  async function play(clip, id) {
    if (!clip || !Number.isFinite(clip.start) || clip.end <= clip.start) return;
    const wasPlaying = playing === id;
    stop();
    if (wasPlaying) { paintPlayback(); return; }
    const url = year === 2027 ? `/ets-2027/test-${test}/listening.mp3` : `/local-exam/test-${test}.mp3`;
    if (!audio || new URL(audio.src, location.href).pathname !== url) { audio = new Audio(url); audio.preload = 'metadata'; }
    const nonce = ++playbackGeneration, player = audio;
    const request = new AbortController();
    playbackRequest = request;
    playing = id; paintPlayback();
    try {
      await waitForMedia(player, 'loadedmetadata', request.signal, () => player.readyState >= 1);
      if (nonce !== playbackGeneration) return;
      player.currentTime = clip.start;
      await waitForMedia(player, 'seeked', request.signal, () => !player.seeking);
      if (nonce !== playbackGeneration) return;
      await player.play();
      if (nonce !== playbackGeneration) return;
      const monitor = () => {
        if (nonce !== playbackGeneration) return;
        if (player.currentTime >= clip.end || player.ended || player.error) { stop(); paintPlayback(); return; }
        frame = requestAnimationFrame(monitor);
      };
      timeListener = () => { if (player.currentTime >= clip.end) { stop(); paintPlayback(); } };
      player.addEventListener('timeupdate', timeListener);
      monitor();
    } catch { if (nonce === playbackGeneration) { stop(); error = 'Không phát được audio. Vui lòng thử lại.'; render(); } }
  }
  function screen(account) {
    const group = selectedGroup(), partGroups = groups.filter(g => g.part === part);
    const all = progress(partGroups.flatMap(g => g.lines)), total = all.correct + all.wrong + all.blank;
    const shown = group?.lines.filter(l => !onlyWrong || status(l) === 'wrong') ?? [];
    return `${header(account,'practice')}<main class="container practice-page" data-scene="practice">
      <section class="practice-title"><div><div class="eyebrow">${icon('headphones',20)} Luyện nghe · ETS ${year}</div><h1>Ôn Listening</h1><p>Nghe từng câu, chép lại nội dung và kiểm tra đáp án.</p></div><div class="practice-filters"><div class="practice-select"><label for="practice-year">Bộ đề</label><select id="practice-year" data-practice-year>${[2027,2022].map(y=>`<option value="${y}" ${year===y?'selected':''}>ETS ${y}</option>`).join('')}</select></div><div class="practice-select"><label for="practice-test">Đề luyện</label><select id="practice-test" data-practice-test>${Array.from({length:10},(_,i)=>`<option value="${i+1}" ${test===i+1?'selected':''}>Test ${i+1}</option>`).join('')}</select></div></div></section>
      <div class="practice-parts" aria-label="Chọn Part">${partNames.map((name,i)=>`<button class="panel practice-part" data-action="practice-part" data-id="${i+1}" aria-pressed="${part===i+1}"><span class="section-icon">${icon(i===0?'image':i===1?'signal':i===2?'users':'headphones',22)}</span><span><strong>Part ${i+1}</strong><small>${name}</small></span></button>`).join('')}</div>
      ${error ? `<p class="notice" role="status">${escape(error)} ${!groups.length?'<button data-action="practice-retry" class="button secondary compact">Thử lại</button>':''}</p>` : ''}
      ${loading ? '<section class="panel empty-state" role="status">Đang tải nội dung luyện nghe…</section>' : groups.length ? `<div class="practice-workspace"><aside class="panel practice-navigator"><div class="practice-nav-heading"><h2>Part ${part}</h2><span class="count">${partGroups.length} nhóm</span></div><div class="practice-progress"><span><strong>${all.correct}</strong>/${total} câu đúng</span><span>${all.wrong} sai</span></div><div class="practice-progress-track"><i style="width:${total?all.correct/total*100:0}%"></i></div><div class="practice-group-grid">${partGroups.map(g=>{const counts=progress(g.lines);return `<button class="practice-group ${counts.wrong?'has-errors':''}" data-action="practice-group" data-id="${g.q}" aria-pressed="${g.q===groupId}"><span>${g.q===g.last?g.q:`${g.q}–${g.last}`}</span><small>${counts.correct}/${g.lines.length}</small></button>`}).join('')}</div></aside>
      <section class="panel practice-lesson">${group?`<div class="practice-lesson-head"><div><h2>${label(group)}</h2><p>${partNames[part-1]} · ${group.lines.length} đoạn luyện nghe</p></div><button class="button secondary compact" data-action="practice-play-group" data-id="group-${group.q}" aria-pressed="false">${icon('play',17)}Nghe cả nhóm</button></div><div class="practice-toolbar"><label><input type="checkbox" data-practice-wrong ${onlyWrong?'checked':''}> Chỉ câu sai</label><span>Không tính chữ hoa và dấu câu</span></div>
      <div class="practice-lines">${shown.length?shown.map((line)=>{const current=state(line),open=revealed.has(key(line));return `<article class="practice-line ${current.status==='wrong'?'is-wrong':current.status==='correct'?'is-correct':''}" data-practice-line="${escape(line.id)}"><div class="practice-line-head"><span><strong>${escape(line.label)}</strong> <span class="practice-duration">${Math.max(1,Math.round(line.end-line.start))}s</span>${line.timingQuality && line.timingQuality !== "word-aligned" ? `<span class="practice-timing-note" title="Mốc cắt chưa được khớp đầy đủ với từng từ trong audio gốc.">Mốc gần đúng</span>` : ""}</span><div class="practice-play-actions">${line.timingQuality && line.timingQuality !== "word-aligned" ? `<button class="button secondary compact practice-expanded" data-action="practice-play-expanded" data-id="expanded-${escape(line.id)}" aria-pressed="false" title="Nghe thêm 1,2 giây ở đầu và cuối đoạn">${icon("play",17)}Nghe rộng</button>` : ""}<button class="button secondary compact practice-play" data-action="practice-play" data-id="${escape(line.id)}" aria-pressed="false">${icon('play',17)}Play</button></div></div><label class="visually-hidden" for="practice-${escape(line.id)}">Chép chính tả ${escape(line.label)}</label><textarea id="practice-${escape(line.id)}" data-practice-input="${escape(line.id)}" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="Nhập những gì bạn nghe được…" rows="2">${escape(current.input||'')}</textarea><div class="practice-line-actions"><span class="practice-feedback" role="status">${current.status==='correct'?'Đúng rồi!':current.status==='wrong'?'Chưa đúng · hãy nghe lại':!line.text?'Thiếu bản chép chuẩn':''}</span><button class="button secondary compact" data-action="practice-reveal" data-id="${escape(line.id)}" aria-expanded="${open}">${icon(open?'eyeOff':'eye',16)}${open?'Ẩn nội dung':'Hiện nội dung'}</button><button class="button primary compact" data-action="practice-check" data-id="${escape(line.id)}" ${!line.text?'disabled title="Chưa có bản chép chuẩn để kiểm tra"':''}>Kiểm tra</button></div>${open?`<div class="practice-transcript"><span>Nội dung</span><p>${escape(line.text||'Bản scan hiện chưa có nội dung nhận dạng đáng tin cậy cho đoạn này. Bạn vẫn có thể nghe và chép chính tả.')}</p></div>`:''}</article>`}).join(''):'<p class="practice-empty">Không có câu sai trong nhóm này.</p>'}</div><div class="practice-lesson-footer"><button class="button secondary" data-action="practice-step" data-id="-1" ${partGroups[0]===group?'disabled':''}>${icon('left',17)}Nhóm trước</button><button class="button primary" data-action="practice-step" data-id="1" ${partGroups.at(-1)===group?'disabled':''}>Nhóm tiếp ${icon('arrow',17)}</button></div>`:'<p>Chọn nhóm câu để luyện nghe.</p>'}</section></div>` : '<section class="panel empty-state">Chưa có dữ liệu luyện nghe.</section>'}
      <p class="practice-note">Tiến độ chép chính tả được lưu trên trình duyệt này. Nội dung và mốc cắt được trích xuất từ tài liệu gốc; có thể có sai sót nhận dạng hoặc lệch nhẹ ở một số câu.</p>
    </main>`;
  }
  function input(target) {
    const line = lineFor(target.dataset.practiceInput); if (!line) return;
    const prev = state(line); saved[key(line)] = { ...prev, input: target.value }; save();
  }
  function action(action, id) {
    error = '';
    switch(action) {
      case 'practice-retry': return load();
      case 'practice-part': stop(); part = Number(id); groupId = [1,7,32,71][part-1]; onlyWrong=false; render(); break;
      case 'practice-group': stop(); groupId=Number(id); onlyWrong=false; render(); break;
      case 'practice-step': { const list=groups.filter(g=>g.part===part); const next=list[list.findIndex(g=>g.q===groupId)+Number(id)]; if(next){stop();groupId=next.q;onlyWrong=false;render();}break; }
      case 'practice-play-group': return play(selectedGroup(), id);
      case 'practice-play': return play(lineFor(id), id);
      case 'practice-play-expanded': { const line=lineFor(id.replace(/^expanded-/,'')),group=selectedGroup(); if(line&&group)return play({start:Math.max(group.start,line.start-1.2),end:Math.min(group.end,line.end+1.2)},id); break; }
      case 'practice-reveal': { const line=lineFor(id);if(line){if(revealed.has(key(line)))revealed.delete(key(line));else revealed.add(key(line));render();paintPlayback();}break; }
      case 'practice-check': { const line=lineFor(id);if(!line||!line.text)return; const value=state(line).input||'';saved[key(line)]={input:value,status:checkDictation(value,line.text)};save();render();paintPlayback();break; }
    }
  }
  function change(target) { if(target.matches('[data-practice-year]')) return load(1, Number(target.value));if(target.matches('[data-practice-test]')) return load(Number(target.value));if(target.matches('[data-practice-wrong]')){onlyWrong=target.checked;render();paintPlayback();} }
  return { reset, load, screen, stop, action, input, change, ensure: () => !groups.length&&!loading&&!error ? load() : undefined };
}

