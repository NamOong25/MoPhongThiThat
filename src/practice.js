import { createClipPlayer } from './practice-audio.js';
import { gapsFor } from './practice-gaps.js';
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
  let owner, year = 2022, test = 1, part = 1, groupId = 1, groups = [], loading = false, error = '', generation = 0;
  const clipPlayer = createClipPlayer();
  let mode = 'gaps';
  let saved = {}, revealed = new Set(), onlyWrong = false;
  let audio, playing, frame, timeListener, playbackRequest, playbackGeneration = 0;
  const storageKey = () => `toeic-listening-practice:${mode === 'gaps' ? 'gaps-v1' : 'v1'}:${owner}`;
  const key = line => year === 2022 ? `${test}:${line.id}` : `${year}:${test}:${line.id}`;
  const state = line => {
    const current = saved[key(line)] || {};
    if (mode !== 'dictation' || !line.joinedId || current.joined) return current;
    // Old dictation attempts may have a separate answer for a short
    // greeting. Show both answers together until the first edit or check.
    const second = saved[key({id:line.joinedId})];
    const input = [current.input,second?.input].filter(Boolean).join(' ');
    const checked = current.status === 'correct' || second?.status === 'correct'
      || current.status === 'wrong' || second?.status === 'wrong';
    return {input, status:checked ? checkDictation(input,line.text) : 'blank'};
  };
  const status = line => state(line).status || 'blank';
  const save = () => { try { localStorage.setItem(storageKey(), JSON.stringify(saved)); } catch {} };
  function stop() {
    ++playbackGeneration;
    playbackRequest?.abort();
    clipPlayer.stop();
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
    mode = 'gaps'; owner = next; year = 2022; test = 1; part = 1; groupId = 1; groups = []; revealed.clear(); onlyWrong = false; error = '';
    ++generation; loading = false;
    restore();
  }
  function restore() {
    try { saved = JSON.parse(localStorage.getItem(storageKey()) || '{}') || {}; } catch { saved = {}; }
  }
  async function load(number = test, edition = year) {
    stop();
    if (![2022, 2027].includes(edition) || !Number.isInteger(number) || number < 1 || number > 10) return;
    year = edition; test = number; groups = []; groupId = [1,7,32,71][part-1]; loading = true; error = ''; revealed.clear(); onlyWrong = false;
    const nonce = ++generation;
    render();
    try {
      const response = await fetch(`/listening/ets-${edition}/test-${number}.json`, {cache:'no-cache'});
      if (!response.ok) throw new Error('Chưa tải được dữ liệu ôn Listening.');
      const data = await response.json();
      if (data.test !== number || (data.year ?? 2022) !== edition || !Array.isArray(data.groups) || !data.groups.length) throw new Error('Dữ liệu ôn Listening không hợp lệ.');
      if (nonce !== generation) return;
      for (const group of data.groups) {
        for (const line of group.lines) {
          if (!line.text) throw new Error('Thiếu nội dung luyện nghe. Hãy tải lại trang.');
          line.gaps = gapsFor(line.text);
        }
      }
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
    const nonce = ++playbackGeneration;
    const request = new AbortController();
    playbackRequest = request;
    playing = id; paintPlayback();
    try {
      if (year === 2022) {
        await clipPlayer.play(test, selectedGroup(), clip, request.signal, () => {
          if (nonce === playbackGeneration) { stop(); paintPlayback(); }
        });
        return;
      }
      const url = `/ets-2027/test-${test}/listening.mp3`;
      if (!audio || new URL(audio.src, location.href).pathname !== url) { audio = new Audio(url); audio.preload = 'metadata'; }
      const player = audio;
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

  function exercise(line, current) {
    const id = escape(line.id);
    if (mode === 'dictation') {
      return `<label class="visually-hidden" for="practice-${id}">Chép chính tả ${escape(line.label)}</label>
        <textarea id="practice-${id}" data-practice-input="${id}" spellcheck="false" autocapitalize="off" autocomplete="off"
          placeholder="Nhập những gì bạn nghe được." rows="2">${escape(current.input || '')}</textarea>`;
    }
    let offset = 0, prompt = '';
    line.gaps.forEach(({ index, answer }, i) => {
      prompt += escape(line.text.slice(offset, index));
      const mark = current.marks?.[i];
      const width = Math.max(6, Math.min(18, answer.length + 3));
      prompt += `<input type="text" class="practice-gap ${mark ? 'is-' + mark : ''}"
        data-practice-input="${id}" data-gap="${i}" style="width:${width}ch"
        aria-label="${escape(line.label)}, ô ${i+1} trên ${line.gaps.length}${mark === 'wrong' ? ', chưa đúng' : mark === 'correct' ? ', đúng' : ''}"
        aria-invalid="${mark === 'wrong'}" value="${escape(current.values?.[i] || '')}"
        maxlength="60" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false">`;
      offset = index + answer.length;
    });
    return `<div class="practice-sentence" lang="en">${prompt}${escape(line.text.slice(offset))}</div>`;
  }

  function renderLine(line) {
    const current = state(line), open = revealed.has(key(line)), id = escape(line.id);
    const uncertain = line.timingQuality === 'partial' || line.timingQuality === 'estimated';
    const count = current.marks?.filter(m => m === 'correct').length ?? 0;
    const feedback = current.status === 'correct' ? 'Đúng rồi!' : current.status !== 'wrong' ? ''
      : mode === 'gaps' ? `Đúng ${count}/${line.gaps.length} ô · Nghe lại và sửa ô đỏ` : 'Chưa đúng · Hãy nghe lại';
    return `<article class="practice-line is-${status(line)}" data-practice-line="${id}">
      <div class="practice-line-head">
        <span><strong>${escape(line.label)}</strong> <span class="practice-duration">${Math.max(1,Math.round(line.end-line.start))}s</span>
        ${uncertain ? '<span class="practice-timing-note">Mốc gần đúng</span>' : ''}</span>
        <div class="practice-play-actions">
          ${uncertain ? `<button class="button secondary compact practice-expanded" data-action="practice-play-expanded" data-id="expanded-${id}" aria-pressed="false" title="Nghe thêm 1,2 giây ở đầu và cuối đoạn">${icon('play',17)}Nghe rộng</button>` : ''}
          <button class="button secondary compact practice-play" data-action="practice-play" data-id="${id}" aria-pressed="false">${icon('play',17)}Play</button>
        </div>
      </div>
      ${exercise(line, current)}
      <div class="practice-line-actions">
        <span class="practice-feedback" role="status">${feedback}</span>
        <button class="button secondary compact" data-action="practice-reveal" data-id="${id}" aria-expanded="${open}">${icon(open?'eyeOff':'eye',16)}${open?'Ẩn nội dung':'Hiện nội dung'}</button>
        <button class="button primary compact" data-action="practice-check" data-id="${id}">Kiểm tra</button>
      </div>
      ${open ? `<div class="practice-transcript"><span>Nội dung</span><p lang="en">${escape(line.text)}</p></div>` : ''}
    </article>`;
  }

  function screen(account) {
    const group = selectedGroup(), partGroups = groups.filter(g => g.part === part);
    const all = progress(partGroups.flatMap(g => g.lines)), total = all.correct + all.wrong + all.blank;
    const shown = group?.lines.filter(l => !onlyWrong || status(l) === 'wrong') ?? [];
    return `${header(account,'practice')}<main class="container practice-page" data-scene="practice">
      <section class="practice-title"><div><div class="eyebrow">${icon('headphones',20)} Luyện nghe · ETS ${year}</div><h1>Ôn Listening</h1><p>${mode === 'gaps' ? 'Nghe từng câu và điền từ còn thiếu vào các ô trống.' : 'Nghe từng câu, chép lại nội dung và kiểm tra đáp án.'}</p></div><div class="practice-filters"><div class="practice-select"><label for="practice-year">Bộ đề</label><select id="practice-year" data-practice-year>${[2027,2022].map(y=>`<option value="${y}" ${year===y?'selected':''}>ETS ${y}</option>`).join('')}</select></div><div class="practice-select"><label for="practice-test">Đề luyện</label><select id="practice-test" data-practice-test>${Array.from({length:10},(_,i)=>`<option value="${i+1}" ${test===i+1?'selected':''}>Test ${i+1}</option>`).join('')}</select></div></div></section>
      <div class="practice-mode" role="group" aria-label="Kiểu bài luyện nghe">
        <button data-action="practice-mode" data-id="gaps" aria-pressed="${mode === 'gaps'}">Điền từ còn thiếu</button>
        <button data-action="practice-mode" data-id="dictation" aria-pressed="${mode === 'dictation'}">Chép cả câu</button>
      </div>
      <div class="practice-parts" aria-label="Chọn Part">${partNames.map((name,i)=>`<button class="panel practice-part" data-action="practice-part" data-id="${i+1}" aria-pressed="${part===i+1}"><span class="section-icon">${icon(i===0?'image':i===1?'signal':i===2?'users':'headphones',22)}</span><span><strong>Part ${i+1}</strong><small>${name}</small></span></button>`).join('')}</div>
      ${error ? `<p class="notice" role="status">${escape(error)} ${!groups.length?'<button data-action="practice-retry" class="button secondary compact">Thử lại</button>':''}</p>` : ''}
      ${loading ? '<section class="panel empty-state" role="status">Đang tải nội dung luyện nghe…</section>' : groups.length ? `<div class="practice-workspace"><aside class="panel practice-navigator"><div class="practice-nav-heading"><h2>Part ${part}</h2><span class="count">${partGroups.length} nhóm</span></div><div class="practice-progress"><span><strong>${all.correct}</strong>/${total} câu đúng</span><span>${all.wrong} sai</span></div><div class="practice-progress-track"><i style="width:${total?all.correct/total*100:0}%"></i></div><div class="practice-group-grid">${partGroups.map(g=>{const counts=progress(g.lines);return `<button class="practice-group ${counts.wrong?'has-errors':''}" data-action="practice-group" data-id="${g.q}" aria-pressed="${g.q===groupId}"><span>${g.q===g.last?g.q:`${g.q}–${g.last}`}</span><small>${counts.correct}/${g.lines.length}</small></button>`}).join('')}</div></aside>
      <section class="panel practice-lesson">${group?`<div class="practice-lesson-head"><div><h2>${label(group)}</h2><p>${partNames[part-1]} · ${group.lines.length} đoạn luyện nghe</p></div><button class="button secondary compact" data-action="practice-play-group" data-id="group-${group.q}" aria-pressed="false">${icon('play',17)}Nghe cả nhóm</button></div><div class="practice-toolbar"><label><input type="checkbox" data-practice-wrong ${onlyWrong?'checked':''}> Chỉ câu sai</label><span>${mode === 'gaps' ? 'Mỗi ô một từ · Enter để sang ô tiếp theo hoặc kiểm tra' : 'Không tính chữ hoa và dấu câu'}</span></div>
      <div class="practice-lines">${shown.length?shown.map(renderLine).join(''):'<p class="practice-empty">Không có câu sai trong nhóm này.</p>'}</div><div class="practice-lesson-footer"><button class="button secondary" data-action="practice-step" data-id="-1" ${partGroups[0]===group?'disabled':''}>${icon('left',17)}Nhóm trước</button><button class="button primary" data-action="practice-step" data-id="1" ${partGroups.at(-1)===group?'disabled':''}>Nhóm tiếp ${icon('arrow',17)}</button></div>`:'<p>Chọn nhóm câu để luyện nghe.</p>'}</section></div>` : '<section class="panel empty-state">Chưa có dữ liệu luyện nghe.</section>'}
      <p class="practice-note">Hai kiểu bài có tiến độ riêng trên trình duyệt này. Các đoạn có mốc gần đúng có thêm nút Nghe rộng.</p>
    </main>`;
  }

  function input(target) {
    const line = lineFor(target.dataset.practiceInput);
    if (!line) return;
    const prev = state(line);
    // Keep a failed attempt in the retry queue until the next check.
    const status = prev.status === 'wrong' ? 'wrong' : 'blank';
    if (mode === 'gaps') {
      const i = Number(target.dataset.gap);
      const values = [...(prev.values || [])], marks = [...(prev.marks || [])];
      values[i] = target.value;
      marks[i] = null;
      saved[key(line)] = { values, marks, status };
      target.classList.remove('is-wrong','is-correct');
      target.setAttribute('aria-invalid','false');
      target.setAttribute('aria-label', `${line.label}, ô ${i+1} trên ${line.gaps.length}`);
    } else {
      saved[key(line)] = { input: target.value, status, joined: !!line.joinedId };
    }
    const article = target.closest('article');
    article.classList.remove('is-correct');
    article.querySelector('.practice-feedback').textContent = '';
    save();
    if (prev.status === 'correct') {
      const partLines = groups.filter(g => g.part === part).flatMap(g => g.lines);
      const count = progress(partLines).correct;
      document.querySelector('.practice-progress strong').textContent = count;
      document.querySelector('.practice-progress-track i').style.width = count / partLines.length * 100 + '%';
      const group = selectedGroup();
      document.querySelector('.practice-group[aria-pressed=true] small').textContent = progress(group.lines).correct + '/' + group.lines.length;
    }
  }
  function check(line) {
    if (!line) return;
    const current = state(line);
    if (mode === 'gaps') {
      const values = current.values || [];
      const marks = line.gaps.map(({answer}, i) =>
        checkDictation(values[i], answer) === 'correct' ? 'correct' : 'wrong');
      saved[key(line)] = { values, marks, status: marks.includes('wrong') ? 'wrong' : 'correct' };
    } else {
      const input = current.input || '';
      saved[key(line)] = {input, status: checkDictation(input, line.text), joined: !!line.joinedId};
    }
    save();
    render();
    paintPlayback();
    const article = document.querySelector(`[data-practice-line="${line.id}"]`);
    article?.querySelector('input.is-wrong')?.focus({preventScroll:true});
  }
  function keydown(event) {
    const {target} = event;
    if (event.key !== 'Enter' || event.isComposing || !target.matches('[data-gap]')) return;
    event.preventDefault();
    const next = target.closest('article').querySelector(`[data-gap="${Number(target.dataset.gap)+1}"]`);
    if (next) next.focus();
    else check(lineFor(target.dataset.practiceInput));
  }
  function action(action, id) {
    error = '';
    switch(action) {
      case 'practice-mode':
        if (!['gaps', 'dictation'].includes(id) || id === mode) return;
        mode = id; onlyWrong = false; revealed.clear(); restore(); render(); paintPlayback();
        break;
      case 'practice-retry': return load();
      case 'practice-part': stop(); part = Number(id); groupId = [1,7,32,71][part-1]; onlyWrong=false; render(); break;
      case 'practice-group': stop(); groupId=Number(id); onlyWrong=false; render(); break;
      case 'practice-step': { const list=groups.filter(g=>g.part===part); const next=list[list.findIndex(g=>g.q===groupId)+Number(id)]; if(next){stop();groupId=next.q;onlyWrong=false;render();}break; }
      case 'practice-play-group': return play(selectedGroup(), id);
      case 'practice-play': return play(lineFor(id), id);
      case 'practice-play-expanded': { const line=lineFor(id.replace(/^expanded-/,'')),group=selectedGroup(); if(line&&group)return play({start:Math.max(group.start,line.start-1.2),end:Math.min(group.end,line.end+1.2)},id); break; }
      case 'practice-reveal': { const line=lineFor(id);if(line){if(revealed.has(key(line)))revealed.delete(key(line));else revealed.add(key(line));render();paintPlayback();}break; }
      case 'practice-check': return check(lineFor(id));
    }
  }
  function change(target) { if(target.matches('[data-practice-year]')) return load(1, Number(target.value));if(target.matches('[data-practice-test]')) return load(Number(target.value));if(target.matches('[data-practice-wrong]')){onlyWrong=target.checked;render();paintPlayback();} }
  return { reset, load, screen, stop, action, input, keydown, change, ensure: () => !groups.length&&!loading&&!error ? load() : undefined };
}

