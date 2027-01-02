import { accessRequest, adminScreen, signInScreen, waitingScreen } from './access.js';
import { DEFAULT_EXAM_YEAR, loadCatalog } from './exams.js';
import { icon } from './icons.js';
import { createListeningPractice } from './practice.js';
import { changeLayout, trackSpotlight } from './motion.js';
import { paperExams } from './paper-exam.js';
import { ets2027Exams } from './ets-2027.js';
import { loadPaperContent } from './paper-content.js';
import { currentPaperFiles, loadPaperFiles } from './paper-files.js';
import { renderPaperPdf } from './paper-pdf.js';
import { advanceTime, beginReading, clockText, finishAttempt, groupAt, listeningPartAt, newAttempt, readStore, reserveExam, storageAvailable, useUserStore, writeStore } from './session.js';
import { audioContent, escape, examScreen, historyScreen, home, readingReviewBody, resultQuestionBody, resultScreen, volumeControl } from './views.js';

const app = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
const practice = createListeningPractice({ render: () => { if (view === 'practice') render(); } });
trackSpotlight(app);
let exams = [];
let errors = [];
let store = readStore();
let view = 'home';
let layout = 'grid';
let selectedYear = DEFAULT_EXAM_YEAR;
let selectedHistoryYear = 'all';
let resultId;
let demoSound;
let player;
let playerId;
let audioStatus = 'recover';
let audioBlobUrl;
let playbackElapsed = 0;
let lastAudioProgress = 0;
let startDownload;
let volume = 0.8;
try {
  const saved = localStorage.getItem('toeic-studio-volume');
  if (saved !== null && Number.isFinite(Number(saved))) volume = Math.max(0, Math.min(1, Number(saved)));
} catch {}
let readingReview = false;
let reviewFilter = 'all';
let onlyMistakes = false;
let shownGroup;
let visibleAttempt;
let visiblePhase;
let selectedExam;
let account;
let adminLogin = false;
let accessMessage = '';
let users = [];
let selectedUser;
let userHistory = [];
let remoteHistory = [];
let releaseExam;
let syncing;
let renderedScene;

const activeExam = () => exams.find(({ id }) => id === store.active?.examId);
const listeningElapsed = () => Math.max(playbackElapsed, Number.isFinite(player?.currentTime) ? player.currentTime : 0);
const activeGroup = () => {
  const exam = activeExam();
  const phase = store.active.phase;
  if (phase === 'listening') return groupAt(exam.listening, listeningElapsed());
  return exam[phase].find(({ questions }) => questions.some(({ id }) => id === store.active[`${phase}Position`])) ?? exam[phase][0];
};
const secondsLeft = () => store.active.phase === 'listening'
  ? Math.max(0, Math.ceil((activeExam().audioDuration ?? activeExam().listeningSeconds) - listeningElapsed()))
  : Math.max(0, Math.ceil((store.active.deadline - Date.now()) / 1000));

function revealScene() {
  const scene = app.querySelector('main[data-scene]');
  if (scene && scene.dataset.scene !== renderedScene) {
    scene.classList.add('scene-enter');
    renderedScene = scene.dataset.scene;
  }
}

function render({ preserveFocus = false } = {}) {
  if (!account || !account.allowed || account.role === 'admin') {
    app.innerHTML = !account ? signInScreen(adminLogin, accessMessage) : account.role === 'admin'
      ? adminScreen({ users, selected: selectedUser, history: userHistory, message: accessMessage })
      : waitingScreen(account, accessMessage);
    revealScene();
    return;
  }
  const focus = preserveFocus ? document.activeElement : null;
  const result = view === 'result' ? store.history.find(({ id }) => id === resultId) ?? remoteHistory.find(({ id }) => id === resultId) : undefined;
  if (view === 'exam' && store.active && activeExam()) {
    const gridPosition = app.querySelector('.question-grid')?.scrollTop;
    const previousQuestion = app.querySelector('.question')?.dataset.question;
    const canPreservePdf = visibleAttempt === store.active.id && visiblePhase === store.active.phase;
    const previousGroup = shownGroup;
    shownGroup = activeGroup();
    const passagePosition = previousGroup === shownGroup && canPreservePdf ? app.querySelector('.question-media')?.scrollTop : undefined;
    visibleAttempt = store.active.id;
    visiblePhase = store.active.phase;
    const markup = examScreen({ exam: activeExam(), attempt: store.active, group: shownGroup, seconds: secondsLeft(), audioStatus, readingReview, documentUrl: currentPaperFiles(activeExam())?.document, volume, listeningPart: listeningPartAt(activeExam().listening, listeningElapsed()) });
    const pdfPanel = canPreservePdf ? app.querySelector('.paper-document') : null;
    if (pdfPanel) {
      const next = document.createElement('template');
      next.innerHTML = markup;
      const nextPdf = next.content.querySelector('.paper-document');
      if (nextPdf.dataset.page !== pdfPanel.dataset.page || nextPdf.dataset.file !== pdfPanel.dataset.file) pdfPanel.replaceWith(nextPdf);
      for (const selector of ['.exam-stage', '.question-panel', '.navigator']) {
        app.querySelector(selector).replaceWith(next.content.querySelector(selector));
      }
    } else {
      app.innerHTML = markup;
    }
    const documentPanel = app.querySelector('.paper-document');
    if (documentPanel) renderPaperPdf(documentPanel);
    const passage = app.querySelector('.question-media');
    if (passage && passagePosition !== undefined) passage.scrollTop = passagePosition;
    const grid = app.querySelector('.question-grid');
    if (grid && gridPosition !== undefined && canPreservePdf) {
      grid.scrollTop = gridPosition;
      const current = grid.querySelector('[aria-current]');
      if (current && current.dataset.id !== previousQuestion) {
        const box = current.getBoundingClientRect();
        const viewport = grid.getBoundingClientRect();
        if (box.top < viewport.top || box.bottom > viewport.bottom) {
          grid.scrollTop += box.top - viewport.top - (viewport.height - box.height) / 2;
        }
      }
    }
    const question = app.querySelector('.question');
    if (question && question.dataset.question !== previousQuestion) question.closest('.question-items').classList.add('question-enter');
    if (visiblePhase === 'listening' && previousGroup !== shownGroup && canPreservePdf) window.scrollTo(0, 0);
  } else if (view === 'result' && result) {
    app.innerHTML = resultScreen(result, onlyMistakes, account);
  } else if (view === 'history') {
    const entries = new Map(remoteHistory.map((result) => [result.id, result]));
    for (const result of store.history) entries.set(result.id, result);
    const history = [...entries.values()].sort((a, b) => b.endedAt - a.endedAt);
    app.innerHTML = historyScreen(history, account, accessMessage, selectedHistoryYear);
  } else if (view === 'practice') {
    app.innerHTML = practice.screen(account);
  } else {
    app.innerHTML = home(exams, errors, account, Boolean(store.active), layout, selectedYear);
  }
  revealScene();
  if (!storageAvailable && !app.querySelector('.storage-notice')) {
    app.insertAdjacentHTML('afterbegin', '<div class="storage-notice" role="status">Trình duyệt đang chặn hoặc đã hết chỗ lưu dữ liệu. Bài làm trong phiên này có thể mất khi tải lại trang.</div>');
  }
  if (focus?.dataset.action) {
    [...app.querySelectorAll('[data-action]')].find((element) => element.dataset.action === focus.dataset.action && element.dataset.id === focus.dataset.id)?.focus({ preventScroll: true });
  }
}

function navigate(page) {
  if (page !== 'practice') practice.stop();
  if (page !== 'exam') {
    if (view === 'exam' && store.active?.id === visibleAttempt) return;
    releaseRoom();
    stopPlayer();
  }
  view = page;
  render();
  window.scrollTo(0, 0);
}

function warnBeforeLeaving(event) {
  event.preventDefault();
  event.returnValue = '';
}

function releaseRoom() {
  window.removeEventListener('beforeunload', warnBeforeLeaving);
  releaseExam?.();
  releaseExam = undefined;
}

function tick() {
  if (account?.role !== 'user' || !account.allowed) return;
  const previous = store;
  store = readStore();
  if (view !== 'exam') {
    if (store !== previous) render();
    return;
  }
  if (!store.active || store.active.id !== visibleAttempt) {
    if (dialog.open) dialog.close();
    resultId = store.history.find(({ id }) => id === visibleAttempt)?.id;
    navigate(resultId ? 'result' : 'home');
    return;
  }
  const exam = activeExam();
  if (store.active.phase === 'listening') {
    const elapsed = listeningElapsed();
    if (elapsed > playbackElapsed + 0.02) {
      playbackElapsed = elapsed;
      lastAudioProgress = Date.now();
    }
    // Follow playback, not the wall clock: a slow device must never skip
    // unanswered questions or start Reading while the narration still plays.
    if (Date.now() - lastAudioProgress > 90_000) {
      resultId = closeInterruptedAttempt()?.id;
      if (dialog.open) dialog.close();
      syncResults();
      navigate('result');
      return;
    }
  }
  const timed = store.active.phase === 'listening' ? store : advanceTime(store, exam, Date.now());
  if (timed !== store) {
    store = writeStore(timed);
    if (timed.history[0]?.id !== previous.history[0]?.id) syncResults();
  }
  const attempt = store.active;
  if (!attempt) {
    if (dialog.open) dialog.close();
    resultId = store.history.find(({ id }) => id === visibleAttempt)?.id;
    navigate(resultId ? 'result' : 'home');
    return;
  }
  if (attempt.id !== visibleAttempt || attempt.phase !== visiblePhase) {
    if (dialog.open) dialog.close();
    stopPlayer();
    readingReview = false;
    render();
  } else if (store !== previous || activeGroup() !== shownGroup) {
    render({ preserveFocus: true });
  }
  const timer = document.querySelector('#timer');
  if (timer) {
    const remaining = secondsLeft();
    const text = clockText(remaining);
    if (timer.lastElementChild.textContent !== text) timer.lastElementChild.textContent = text;
    timer.classList.toggle('time-low', remaining <= 60);
    const reviewTimer = dialog.querySelector('[data-review-timer]');
    if (dialog.open && reviewTimer) {
      reviewTimer.textContent = text;
      reviewTimer.parentElement.classList.toggle('low', remaining <= 60);
    }
  }
}

function sendResult(result) {
  const answers = Object.fromEntries(result.questions.filter(({ selected }) => selected !== null).map(({ id, selected }) => [id, selected]));
  return accessRequest('finish', { ticket: result.ticket, answers, endedAt: result.endedAt, reason: result.reason });
}

function syncResults() {
  if (syncing) return syncing;
  const owner = account;
  const pending = store.history.filter(({ ticket }) => ticket);
  if (account?.role !== 'user' || !pending.length) return Promise.resolve();
  syncing = (async () => {
    for (const result of pending) {
      if (account !== owner) break;
      await sendResult(result);
      if (account !== owner) break;
      const current = readStore();
      store = writeStore({ ...current, history: current.history.map((record) => {
        if (record.id !== result.id) return record;
        const { ticket, ...saved } = record;
        return saved;
      }) });
    }
  })().catch(async (error) => {
    if (account !== owner) return;
    if (error.status === 401) return showExpiredAccount();
    accessMessage = `Bài làm đã lưu trên trình duyệt. Chưa đồng bộ: ${error.message}`;
  }).finally(() => { syncing = undefined; });
  return syncing;
}

async function refreshHistory() {
  const owner = account;
  await syncResults();
  if (account !== owner) return;
  try {
    const { history } = await accessRequest('history');
    if (account !== owner) return;
    remoteHistory = history.map((result) => {
      const exam = exams.find(({ id }) => id === result.examId);
      if (!exam) return result;
      const questions = new Map([...exam.listeningQuestions, ...exam.readingQuestions].map((question) => [question.id, question]));
      return { ...result, questions: result.questions.map((question) => ({ ...questions.get(question.id), ...question })) };
    });
  } catch (error) {
    if (account === owner && error.status === 401) return showExpiredAccount();
    if (account === owner) accessMessage ||= error.message;
  }
  if (account === owner && view === 'history') render();
}

function closeInterruptedAttempt() {
  const exam = activeExam();
  if (!exam) return;
  const id = store.active.id;
  const now = Date.now();
  const timed = store.active.phase === 'listening' ? store : advanceTime(store, exam, now);
  store = writeStore(timed.active ? finishAttempt(timed, exam, now, 'interrupted') : timed);
  return store.history.find((result) => result.id === id);
}

async function applyAccount(next) {
  if (dialog.open) dialog.close();
  releaseRoom();
  stopPlayer();
  account = next;
  practice.reset(next);
  accessMessage = '';
  users = [];
  selectedUser = undefined;
  userHistory = [];
  remoteHistory = [];
  resultId = undefined;
  store = useUserStore(account?.role === 'user' ? account.username : undefined, account?.revision);
  view = 'home';
  selectedYear = DEFAULT_EXAM_YEAR;
  selectedHistoryYear = 'all';
  readingReview = false;
  onlyMistakes = false;
  if (account?.role === 'user' && account.allowed && store.active) {
    const release = await reserveExam(account.username, account.revision);
    try {
      store = readStore();
      if (release && store.active) {
        resultId = closeInterruptedAttempt()?.id;
        if (resultId) view = 'result';
      }
    } finally {
      release?.();
    }
  }
  render();
  if (account?.role === 'user') syncResults();
}

async function showExpiredAccount() {
  await applyAccount(null);
  accessMessage = 'Phiên đăng nhập không còn hợp lệ. Hãy đăng nhập lại.';
  render();
}

function updateAudioStatus(status) {
  if (status === audioStatus) return;
  audioStatus = status;
  const node = document.querySelector('#audio-status');
  if (node) node.innerHTML = audioContent(status);
}

function disposePlayer() {
  const former = player;
  player = undefined;
  playerId = undefined;
  updateAudioStatus('recover');
  if (former) {
    former.pause();
    former.removeAttribute('src');
    former.load();
    former.remove();
  }
}

function stopPlayer() {
  disposePlayer();
  if (navigator.mediaSession) {
    for (const action of ['seekbackward', 'seekforward', 'seekto']) {
      try { navigator.mediaSession.setActionHandler(action, null); } catch {}
    }
  }
  if (audioBlobUrl) URL.revokeObjectURL(audioBlobUrl);
  audioBlobUrl = undefined;
  playbackElapsed = 0;
  lastAudioProgress = 0;
}

function playListening() {
  const attempt = store.active;
  const exam = activeExam();
  if (!exam || attempt.phase !== 'listening') return;
  const source = audioBlobUrl;
  if (!source) return updateAudioStatus('error');
  if (!player || playerId !== attempt.id || audioStatus === 'error') {
    playbackElapsed = listeningElapsed();
    disposePlayer();
    const audio = new Audio();
    audio.hidden = true;
    document.body.append(audio);
    player = audio;
    playerId = attempt.id;
    audio.preload = 'auto';
    audio.controls = false;
    audio.volume = volume;
    audio.playbackRate = 1;
    if (navigator.mediaSession) {
      for (const action of ['seekbackward', 'seekforward', 'seekto']) {
        try { navigator.mediaSession.setActionHandler(action, () => {}); } catch {}
      }
    }
    audio.addEventListener('loadedmetadata', () => {
      if (player !== audio) return;
      // On a technical recovery, never replay already-heard audio.
      if (playbackElapsed > 0) audio.currentTime = Math.min(audio.duration, playbackElapsed);
    });
    audio.addEventListener('playing', () => { if (player === audio) updateAudioStatus('playing'); });
    audio.addEventListener('waiting', () => { if (player === audio) updateAudioStatus('loading'); });
    audio.addEventListener('pause', () => {
      if (player === audio && !audio.ended) {
        updateAudioStatus('recover');
        // Media keys / OS controls must not provide a user-controlled pause.
        audio.play().catch(() => { if (player === audio) updateAudioStatus('blocked'); });
      }
    });
    audio.addEventListener('ratechange', () => { if (audio.playbackRate !== 1) audio.playbackRate = 1; });
    audio.addEventListener('timeupdate', () => { if (player === audio && !audio.seeking) tick(); });
    audio.addEventListener('error', () => { if (player === audio) updateAudioStatus('error'); });
    audio.addEventListener('ended', () => { if (player === audio) completeListening(attempt.id, Date.now()); });
    audio.src = source;
  }
  const audio = player;
  if (audio.readyState >= 1 && audio.currentTime < playbackElapsed) {
    audio.currentTime = Math.min(audio.duration, playbackElapsed);
  }
  updateAudioStatus('loading');
  audio.play().catch((error) => {
    if (player === audio) updateAudioStatus(error.name === 'NotAllowedError' ? 'blocked' : 'error');
  });
}

function completeListening(id, at) {
  const current = readStore();
  if (current.active?.id !== id || current.active.phase !== 'listening') return;
  const exam = exams.find(({ id }) => id === current.active.examId);
  const next = { ...current, active: beginReading(current.active, exam, at) };
  store = writeStore(advanceTime(next, exam, Date.now()));
  if (dialog.open) dialog.close();
  stopPlayer();
  if (store.active) {
    render();
    window.scrollTo(0, 0);
  } else {
    syncResults();
    resultId = id;
    navigate('result');
  }
}

function openDialog(title, body, symbol = 'headphones') {
  dialog.innerHTML = `<div class="dialog-heading"><span class="section-icon">${icon(symbol, 23)}</span><h2 id="dialog-title">${title}</h2><button type="button" class="icon-button" data-action="close" aria-label="Đóng">${icon('close')}</button></div>${body}`;
  if (!dialog.open) dialog.showModal();
}

const soundBlock = () => `<div class="sound-check"><button type="button" class="button secondary" data-action="play-sample">${icon('volume', 18)}Phát âm thanh mẫu</button><span id="sample-status" role="status"></span></div>${volumeControl(volume)}`;

function showGuide() {
  openDialog('Hướng dẫn làm bài', `<ol class="guide">
    <li><strong>Vào phòng thi</strong>Nhập tên đăng nhập, chọn đề và kiểm tra âm thanh trước khi bắt đầu.</li>
    <li><strong>Listening · 100 câu</strong>Audio chỉ phát một lượt, câu hỏi tự chuyển theo bản ghi âm. Không được quay lại hoặc xem trước nhóm khác. Part 3–4 chỉ hiện ba câu của nhóm đang nghe. Có thể chỉnh âm lượng nhưng không dừng hoặc tua audio.</li>
    <li><strong>Reading · 100 câu</strong>Bạn có 75 phút. Di chuyển tự do trong Reading, dùng Mark for review và Review để kiểm tra bài làm. Hết giờ hệ thống tự nộp.</li>
      <li><strong>Nộp bài hoặc thoát</strong>Chọn Nộp bài để xem kết quả. Nếu chọn Thoát khi đang thi, bài sẽ được chốt và lưu cả câu bỏ trống. Tải lại hoặc đóng trang cũng sẽ chốt bài; không có chế độ làm tiếp.</li>
  </ol><div class="dialog-actions"><button type="button" class="button primary" data-action="close">Đã hiểu ${icon('check', 17)}</button></div>`, 'book');
}

function trySound() {
  if (!demoSound) demoSound = new Audio('/media/sound-check.wav');
  demoSound.volume = volume;
  const status = dialog.querySelector('#sample-status');
  demoSound.currentTime = 0;
  demoSound.onended = () => { if (status) status.textContent = 'Đã phát xong.'; };
  demoSound.play().then(() => { if (status) status.textContent = 'Đang phát…'; }).catch(() => { if (status) status.textContent = 'Không phát được âm thanh mẫu.'; });
}

function stopSample() {
  demoSound?.pause();
}

dialog.addEventListener('close', () => {
  stopSample();
  startDownload?.abort();
});

async function downloadExamAudio(exam, signal, status) {
  const source = exam.localMedia ? currentPaperFiles(exam)?.audio : exam.audio;
  if (!source) throw new Error('Audio chưa sẵn sàng. Hãy tải lại trang và thử lại.');
  const response = await fetch(source, { signal });
  if (!response.ok) throw new Error('Không tải được audio. Hãy thử lại.');
  const expected = exam.media?.audio?.size || Number(response.headers.get('content-length'));
  let blob;
  if (response.body && expected > 0) {
    const reader = response.body.getReader();
    const chunks = [];
    let loaded = 0, previousPercent = -1;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        loaded += value.byteLength;
        const percent = Math.min(100, Math.floor(loaded * 100 / expected));
        if (percent !== previousPercent) {
          previousPercent = percent;
          status.textContent = `Đang tải trước audio: ${percent}%. Đồng hồ chưa chạy…`;
        }
      }
    } finally {
      reader.releaseLock();
    }
    blob = new Blob(chunks, { type: response.headers.get('content-type') || 'audio/mpeg' });
  } else {
    blob = await response.blob();
  }
  if (exam.media?.audio?.hash) {
    if (blob.size !== exam.media.audio.size) throw new Error('File audio tải về chưa đầy đủ.');
    status.textContent = 'Đang xác minh audio và mốc chuyển câu…';
    const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
    const hash = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('');
    if (hash !== exam.media.audio.hash) throw new Error('Audio không khớp với đề thi. Vui lòng tải lại trang.');
  }
  if (signal.aborted) throw new DOMException('Đã hủy', 'AbortError');
  return URL.createObjectURL(blob);
}
dialog.addEventListener('submit', async (event) => {
  const form = event.target;
  if (form.id !== 'start-form') return;
  event.preventDefault();
  if (account?.role !== 'user' || !account.allowed || view !== 'home') return;
  const exam = exams.find(({ id }) => id === selectedExam);
  if (!exam) return;
  const owner = account.username;
  const submitButton = form.querySelector('[type="submit"]');
  if (submitButton.disabled) return;
  const status = form.querySelector('.start-status');
  submitButton.disabled = true;
  let release;
  let readyUrl;
  const controller = new AbortController();
  startDownload = controller;
  try {
    if (exam.paper || exam.listening.some(group => !Number.isFinite(group.start) || !Number.isFinite(group.end))) throw new Error('Nội dung hoặc mốc audio chưa sẵn sàng.');
    status.textContent = 'Đang tải trước toàn bộ audio. Đồng hồ chưa chạy…';
    readyUrl = await downloadExamAudio(exam, AbortSignal.any([controller.signal, AbortSignal.timeout(180000)]), status);
    if (!dialog.open || !form.isConnected || account?.username !== owner) return;
    release = await reserveExam(owner, account.revision);
    store = readStore();
    if (!release || store.active) throw new Error('Hãy nộp bài đang làm trước khi bắt đầu lượt mới.');
    status.textContent = 'Đang mở phòng thi…';
    const issued = await accessRequest('start', { examId: exam.id });
    if (!dialog.open || !form.isConnected || account?.username !== owner) return;
    store = readStore();
    if (store.active) throw new Error('Hãy nộp bài đang làm trước khi bắt đầu lượt mới.');
    const next = newAttempt(exam, owner, issued.startedAt);
    store = writeStore({ ...store, active: { ...next, id: issued.id, ticket: issued.ticket } });
    audioBlobUrl = readyUrl;
    readyUrl = undefined;
    playbackElapsed = 0;
    lastAudioProgress = Date.now();
    releaseExam = release;
    release = undefined;
    window.addEventListener('beforeunload', warnBeforeLeaving);
    stopSample();
    dialog.close();
    readingReview = false;
    navigate('exam');
    playListening();
  } catch (error) {
    if (error.status === 401 && account?.username === owner) await showExpiredAccount();
    else if (error.name !== 'AbortError') status.textContent = error.message;
  } finally {
    if (readyUrl) URL.revokeObjectURL(readyUrl);
    if (startDownload === controller) startDownload = undefined;
    release?.();
    submitButton.disabled = false;
  }
});

async function prepare(id) {
  if (view !== 'home' || readStore().active) return;
  let exam = exams.find((item) => item.id === id && !item.archived);
  if (!exam) return;
  selectedExam = id;
  if (exam.paper) {
    const prepared = await loadPaperContent(exam);
    if (selectedExam !== id || view !== 'home' || readStore().active) return;
    exams = exams.map(item => item.id === id ? prepared : item);
    exam = prepared;
  }
  if (exam.localMedia && !currentPaperFiles(exam)) {
    await loadPaperFiles(exam);
    if (selectedExam !== id || view !== 'home' || readStore().active) return;
  }
  const listeningTime = clockText(exam.listeningSeconds);
  const available = !exam.paper && (!exam.localMedia || currentPaperFiles(exam));
  openDialog('Chuẩn bị vào thi', `<div class="exam-brief"><strong>${escape(exam.title)}</strong>
    <div><span>${icon('headphones', 17)}Listening · ${listeningTime}</span><span>${icon('book', 17)}Reading · ${exam.readingSeconds / 60} phút</span></div></div>
    ${soundBlock()}<p class="caution">${icon('bell', 19)}<span>Audio được tải trước khi đồng hồ bắt đầu. Câu hỏi Listening tự chuyển, không quay lại hoặc nhảy câu. Hết Listening sẽ chuyển sang Reading. Rời trang sẽ tự chốt bài; không có chế độ tiếp tục.</span></p>
    <form id="start-form">${available ? '' : '<p class="notice">Đề thi hoặc audio chưa tải được. Hãy đóng hộp thoại, tải lại trang và thử lại.</p>'}<p class="start-status access-message" role="status"></p><div class="dialog-actions"><button class="button secondary" type="button" data-action="close">Quay lại</button><button class="button primary" type="submit" ${available ? '' : 'disabled'}>Bắt đầu Listening ${icon('arrow', 17)}</button></div></form>`);
}

function submit(reason = 'submitted') {
  const exam = activeExam();
  if (!exam || !store.active || (reason !== 'exited' && store.active.phase !== 'reading')) return;
  resultId = store.active.id;
  store = writeStore(finishAttempt(store, exam, Date.now(), reason));
  syncResults();
  if (dialog.open) dialog.close();
  onlyMistakes = false;
  navigate('result');
}

function showExitDialog() {
  const exam = activeExam();
  if (!exam || !store.active) return;
  const questions = exam.listeningQuestions.concat(exam.readingQuestions);
  const answered = questions.filter(({ id }) => store.active.answers[id] !== undefined).length;
  const blank = questions.length - answered;
  openDialog('Thoát bài thi?', `<div class="review-overview"><div><strong>${answered}</strong><span>Đã trả lời</span></div><div><strong>${blank}</strong><span>Bỏ trống</span></div><div><strong>${questions.length}</strong><span>Tổng số câu</span></div></div><p>Bài thi sẽ kết thúc ngay. Hệ thống lưu toàn bộ đáp án đã chọn và các câu bỏ trống vào lịch sử. Bạn có thể xem kết quả nhưng không thể tiếp tục lượt thi này.</p><div class="dialog-actions"><button type="button" class="button secondary" data-action="close">Quay lại bài thi</button><button type="button" class="button primary" data-action="exit-now">Thoát và lưu ${icon('logout', 17)}</button></div>`, 'logout');
}

function showSubmitDialog() {
  const exam = activeExam();
  if (!exam || store.active?.phase !== 'reading') return;
  const unanswered = exam.readingQuestions.filter(({ id }) => store.active.answers[id] === undefined).length;
  const marked = exam.readingQuestions.filter(({ id }) => store.active.marked[id]).length;
  openDialog('Finish test · Nộp bài thi', `${reviewClock()}<p>${unanswered ? `Bạn còn ${unanswered} câu Reading bỏ trống. ` : 'Bạn đã trả lời tất cả câu Reading. '}${marked ? `Có ${marked} câu được đánh dấu xem lại. ` : ''}Xác nhận để kết thúc bài thi và xem kết quả. Sau khi nộp không thể làm tiếp.</p><div class="dialog-actions"><button class="button secondary" data-action="review-nav">Review · Rà soát</button><button class="button primary" data-action="submit">Xác nhận nộp bài ${icon('send', 17)}</button></div>`, 'send');
}

function reviewClock() {
  return `<div class="review-clock">${icon('clock', 17)}Còn lại <strong data-review-timer>${clockText(secondsLeft())}</strong></div>`;
}

function showReadingReview(filter = 'all') {
  if (store.active?.phase !== 'reading') return;
  reviewFilter = filter;
  openDialog('Review · Rà soát Reading', reviewClock() + readingReviewBody(activeExam(), store.active, reviewFilter), 'grid');
}

function jump(id) {
  const exam = activeExam();
  const phase = store.active?.phase;
  if (!exam || phase !== 'reading' || !exam.readingQuestions.some((question) => question.id === id)) return;
  store = writeStore({ ...store, active: { ...store.active, [`${phase}Position`]: id } });
  render();
  const heading = app.querySelector('.question-head h1');
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
  app.querySelector('.question-panel').scrollIntoView({ block: 'nearest' });
}

async function action(event) {
  const target = event.target.closest('button[data-action]');
  if (!target || target.disabled) return;
  const { action, id } = target.dataset;
  if (action === 'close') return dialog.close();
  if (action === 'guide') return showGuide();
  if (action === 'show-password') {
    const input = document.querySelector('#password');
    const hidden = input.type === 'password';
    input.type = hidden ? 'text' : 'password';
    target.innerHTML = icon(hidden ? 'eyeOff' : 'eye', 19);
    target.setAttribute('aria-label', hidden ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
    return;
  }
  if (action === 'logout' && view === 'exam' && store.active) return;
  if (action === 'switch-login') {
    adminLogin = !adminLogin;
    accessMessage = '';
    return render();
  }
  if (action === 'access-delete' && account?.role === 'admin') {
    if (!users.some(user => user.username === id)) return;
    openDialog('Xóa username?', `<p>Bạn có chắc muốn xóa <strong>${escape(id)}</strong>?</p><p class="delete-warning">Quyền làm bài và toàn bộ lịch sử thi đã lưu trên máy chủ của username này sẽ bị xóa vĩnh viễn. Nếu đăng nhập lại, người dùng phải được cấp quyền mới.</p><p class="access-message" role="status"></p><div class="dialog-actions"><button type="button" class="button secondary" data-action="close" autofocus>Hủy</button><button type="button" class="button primary confirm-delete" data-action="access-delete-confirm" data-id="${escape(id)}">${icon('trash', 17)}Xác nhận xóa</button></div>`, 'trash');
    return;
  }
  if (action === 'access-delete-confirm' && account?.role === 'admin') {
    target.disabled = true;
    const owner = account;
    try {
      const response = await accessRequest('delete-user', { username: id });
      if (account !== owner) return;
      users = response.users;
      if (selectedUser === id) { selectedUser = undefined; userHistory = []; }
      if (dialog.open) dialog.close();
      accessMessage = `Đã xóa username ${id}.`;
      render();
    } catch (error) {
      if (account !== owner) return;
      if (error.status === 401) return showExpiredAccount();
      const message = dialog.open && target.isConnected ? dialog.querySelector('.access-message') : null;
      if (message) message.textContent = error.message;
      else { accessMessage = error.message; render(); }
    } finally {
      target.disabled = false;
    }
    return;
  }
  if (action === 'logout' || action === 'refresh-access' || action === 'access-toggle' || action === 'access-history') {
    target.disabled = true;
    accessMessage = '';
    try {
      if (action === 'logout') {
        await syncResults();
        await accessRequest('logout');
        adminLogin = false;
        await applyAccount(null);
      } else if (account?.role === 'admin') {
        if (action === 'access-history') {
          ({ history: userHistory } = await accessRequest('user-history', { username: id }));
          selectedUser = id;
        } else {
          const request = action === 'access-toggle' ? accessRequest('set-access', { username: id, allowed: target.dataset.allowed === 'true' }) : accessRequest('users');
          ({ users } = await request);
        }
        render();
        if (action === 'access-history') document.querySelector('#admin-history')?.scrollIntoView({ block: 'nearest' });
      } else if (action === 'refresh-access') {
        const status = await accessRequest('status');
        await applyAccount(status.account);
      }
    } catch (error) {
      if (error.status === 401) await applyAccount(null);
      accessMessage = error.message;
      render();
    } finally {
      target.disabled = false;
    }
    return;
  }
  if (account?.role !== 'user' || !account.allowed) return;
  if (view === 'practice' && action.startsWith('practice-')) return practice.action(action, id);
  tick();
  switch (action) {
    case 'home': navigate('home'); break;
    case 'practice': if (view !== 'exam') { navigate('practice'); practice.ensure(); } break;
    case 'history':
      if (view === 'exam') break;
      accessMessage = '';
      navigate('history');
      await refreshHistory();
      break;
    case 'view-solutions': {
      if (view !== 'history' && view !== 'result') break;
      const record = store.history.find(item => item.id === id) ?? remoteHistory.find(item => item.id === id);
      if (!record || !/^ets-2027-test-(10|[1-9])$/.test(record.examId)) break;
      await syncResults();
      if (account?.role !== 'user') break;
      const pending = store.history.find(item => item.id === id)?.ticket;
      if (pending) {
        openDialog('Lời giải chi tiết', '<p class="notice">Bài thi chưa đồng bộ. Kiểm tra mạng rồi mở lại lời giải.</p>', 'book');
        break;
      }
      openDialog('Lời giải chi tiết', `<p class="solution-subtitle">${escape(record.title)} · Chọn tài liệu PDF để xem.</p><div class="solution-grid">${[
        ['listening','Listening · Part 1–4','headphones'], ['part5','Reading · Part 5','book'], ['part6','Reading · Part 6','book'], ['part7','Reading · Part 7','book']
      ].map(([part,label,symbol]) => `<a class="solution-link" href="/api/solution?attempt=${encodeURIComponent(id)}&part=${part}" target="_blank" rel="noopener"><span class="solution-icon">${icon(symbol,22)}</span><span><strong>${label}</strong><small>PDF chữa chi tiết</small></span>${icon('arrow',17)}</a>`).join('')}</div>`, 'book');
      break;
    }
    case 'exam-year': {
      if (view !== 'home' || !['2022','2027'].includes(id) || selectedYear === id) break;
      selectedYear = id;
      render({ preserveFocus: true });
      app.querySelector(`[data-action="exam-year"][data-id="${id}"]`)?.focus({ preventScroll: true });
      break;
    }
    case 'history-year': {
      if (view !== 'history' || !['all', '2022', '2027'].includes(id) || selectedHistoryYear === id) break;
      selectedHistoryYear = id;
      render({ preserveFocus: true });
      break;
    }
    case 'view-result':
      if (view !== 'history') break;
      resultId = id;
      onlyMistakes = false;
      navigate('result');
      break;
    case 'result-question': {
      if (view !== 'result') break;
      const result = store.history.find(record => record.id === resultId) ?? remoteHistory.find(record => record.id === resultId);
      const questionId = Number(id);
      if (!result?.questions.some(question => question.id === questionId)) break;
      const exam = exams.find(item => item.id === result.examId);
      const documentUrl = exam?.localMedia ? currentPaperFiles(exam)?.document : undefined;
      const body = resultQuestionBody(result, questionId, exam, onlyMistakes, documentUrl);
      if (!body) break;
      openDialog(`Câu ${questionId}`, body, 'file');
      dialog.scrollTop = 0;
      const title = dialog.querySelector('#dialog-title');
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
      break;
    }
    case 'prepare': await prepare(id); break;
    case 'layout': {
      if (view !== 'home' || layout === id) break;
      layout = id;
      const cards = app.querySelector('.cards');
      changeLayout(cards, layout);
      app.querySelectorAll('[data-action="layout"]').forEach((item) => item.setAttribute('aria-pressed', item === target));
      break;
    }
    case 'sound': openDialog('Kiểm tra âm thanh', `<p>Đeo tai nghe và phát thử để điều chỉnh âm lượng trước khi vào thi.</p>${soundBlock()}`); break;
    case 'play-sample': trySound(); break;
    case 'resume-audio': if (view === 'exam') playListening(); break;
    case 'enlarge': {
      if (view !== 'exam' || !store.active) break;
      const pictures = [...app.querySelectorAll('.question-media img, .scan-question')];
      if (pictures.length) {
        openDialog('Xem hình đề thi', '<div class="image-detail" tabindex="0"></div>', 'zoom');
        dialog.querySelector('.image-detail').append(...pictures.map((picture) => picture.cloneNode()));
      }
      break;
    }
    case 'confirm-submit': if (view === 'exam') showSubmitDialog(); break;
    case 'submit': if (view === 'exam') submit(); break;
    case 'confirm-exit': if (view === 'exam') showExitDialog(); break;
    case 'exit-now': if (view === 'exam') submit('exited'); break;
    case 'jump': jump(Number(id)); break;
    case 'review-nav': showReadingReview(); break;
    case 'review-filter': {
      if (['all', 'blank', 'marked'].includes(id)) showReadingReview(id);
      break;
    }
    case 'review-jump': {
      if (store.active?.phase !== 'reading' || !activeExam()?.readingQuestions.some(question => question.id === Number(id))) break;
      dialog.close();
      readingReview = false;
      jump(Number(id));
      break;
    }
    case 'mark': {
      if (store.active?.phase !== 'reading') break;
      const attempt = store.active;
      store = writeStore({ ...store, active: { ...attempt, marked: { ...attempt.marked, [id]: !attempt.marked[id] } } });
      render({ preserveFocus: true });
      break;
    }
  }
}

app.addEventListener('click', action);
app.addEventListener('submit', async (event) => {
  const form = event.target;
  if (form.id !== 'access-form' && form.id !== 'allow-form') return;
  event.preventDefault();
  const fields = new FormData(form);
  const submitButton = form.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  const username = fields.get('username');
  try {
    if (form.id === 'access-form') {
      const admin = form.dataset.admin === 'true';
      const status = await accessRequest(admin ? 'admin-login' : 'login', { username, ...(admin ? { password: fields.get('password') } : {}) });
      await applyAccount(status.account);
      if (account.role === 'admin') {
        ({ users } = await accessRequest('users'));
        render();
      }
    } else {
      ({ users } = await accessRequest('set-access', { username, allowed: true }));
      accessMessage = 'Đã cấp quyền làm bài.';
      render();
    }
  } catch (error) {
    const status = form.querySelector('.access-message');
    if (form.isConnected && status) status.textContent = error.message;
    else {
      accessMessage = error.message;
      render();
    }
  } finally {
    submitButton.disabled = false;
  }
});
dialog.addEventListener('click', action);
function changeVolume({ target }) {
  if (!target.matches('[data-volume]')) return;
  volume = Math.max(0, Math.min(1, Number(target.value) / 100));
  if (player) player.volume = volume;
  if (demoSound) demoSound.volume = volume;
  target.closest('.volume-control').querySelector('output').textContent = Math.round(volume * 100) + '%';
  try { localStorage.setItem('toeic-studio-volume', String(volume)); } catch {}
}
app.addEventListener('input', changeVolume);
app.addEventListener('keydown', event => { if (view === 'practice') practice.keydown(event); });
app.addEventListener('input', ({target}) => { if (view === 'practice' && target.matches('[data-practice-input]')) practice.input(target); });
dialog.addEventListener('input', changeVolume);
app.addEventListener('change', ({ target }) => {
  if (view === 'practice' && target.matches('[data-practice-year],[data-practice-test],[data-practice-wrong]')) return practice.change(target);
  if (target.dataset.action === 'toggle-review') {
    readingReview = target.checked;
    render({ preserveFocus: true });
  } else if (target.dataset.action === 'toggle-mistakes') {
    onlyMistakes = target.checked;
    render({ preserveFocus: true });
  } else if (target.matches('input[type="radio"]')) {
    const id = Number(target.name.replace('question-', ''));
    const value = Number(target.value);
    const phase = store.active?.phase;
    tick();
    if (view !== 'exam' || !store.active || store.active.phase !== phase) return;
    const question = activeGroup()?.questions.find((question) => question.id === id);
    if (!question || question.options[value] === undefined) return;
    const attempt = store.active;
    store = writeStore({ ...store, active: { ...attempt, answers: { ...attempt.answers, [id]: value } } });
    render();
    const selected = app.querySelector(`input[name="question-${id}"][value="${value}"]`);
    selected?.closest('.option').classList.add('choice-feedback');
    selected?.focus({ preventScroll: true });
  }
});

app.innerHTML = `<main class="splash" role="status">${icon('signal', 34)}Đang tải phòng thi…</main>`;
try {
  const [catalog, structured] = await Promise.all([loadCatalog(), Promise.all(paperExams.map(async (exam) => {
    const [prepared] = await Promise.all([loadPaperContent(exam), loadPaperFiles(exam)]);
    return prepared;
  }))]);
  ({ exams, errors } = catalog);
  exams.push(...structured, ...ets2027Exams);
} catch (error) {
  errors = [error.message];
  exams.push(...paperExams, ...ets2027Exams);
}
try {
  const { account: current } = await accessRequest('status');
  await applyAccount(current);
  if (account?.role === 'admin') {
    ({ users } = await accessRequest('users'));
    render();
  }
} catch (error) {
  accessMessage = error.message;
  render();
}
setInterval(tick, 250);
window.addEventListener('storage', tick);
document.addEventListener('visibilitychange', () => {
  tick();
  if (!document.hidden) syncResults();
});
window.addEventListener('online', syncResults);
window.addEventListener('pagehide', () => {
  if (view !== 'exam') return;
  store = readStore();
  if (!store.active || store.active.id !== visibleAttempt) return;
  const result = closeInterruptedAttempt();
  releaseRoom();
  if (result?.ticket) sendResult(result).catch(() => {
    // The unsynced result remains queued in browser storage.
  });
});
window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    tick();
    syncResults();
  }
});
