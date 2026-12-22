import { icon } from './icons.js';
import { parts, sections } from './exams.js';
import { clockText } from './session.js';

export const letter = (value) => 'ABCD'[value] ?? '—';
export const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

const dateFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' });
export const brand = (button = true) => `<${button ? 'button type="button" class="brand" data-action="home"' : 'div class="brand"'}><img src="/studio/mark.svg" width="40" height="40" alt=""><span>TOEIC <b>Studio</b></span></${button ? 'button' : 'div'}>`;
const button = (text, action, variant = 'primary', symbol = '', id) => `<button type="button" class="button ${variant}" data-action="${action}"${id ? ` data-id="${escape(id)}"` : ''}>${symbol ? icon(symbol, 17) : ''}${text}</button>`;

export function identity(username) {
  return `<div class="account-identity"><span class="avatar" aria-hidden="true">${escape(Array.from(username)[0]?.toUpperCase())}</span>
    <span class="account-name" title="${escape(username)}">${escape(username)}</span>
    <button type="button" class="button logout" data-action="logout" title="Đăng xuất" aria-label="Đăng xuất">${icon('logout', 19)}<span>Đăng xuất</span></button></div>`;
}

function header(account, active = 'home') {
  return `<header class="topbar"><div class="header-inner">${brand()}
    <nav aria-label="Điều hướng">
      ${[['home','grid','Đề thi'], ['history','history','Lịch sử']].map(([action, symbol, text]) =>
        `<button type="button" class="nav-tab" data-action="${action}" ${active === action ? 'aria-current="page"' : ''}>${icon(symbol, 19)}${text}</button>`).join('')}
    </nav>
    <div class="account-actions">
      <button type="button" data-action="sound" class="button secondary sound-button" aria-label="Kiểm tra âm thanh" title="Kiểm tra âm thanh">${icon('headphones', 20)}<span>Kiểm tra âm thanh</span></button>
      ${account ? identity(account.username) : ''}
    </div>
  </div></header>`;
}

export const titleAccent = (text) => `<span class="accent">${text}<svg aria-hidden="true" viewBox="0 0 150 12" preserveAspectRatio="none"><path pathLength="1" d="M3 9Q69 -1 147 5" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="5"/></svg></span>`;

export function heroArtwork() {
  return `<div class="sky" aria-hidden="true"><img src="/studio/study.webp" alt="" width="1122" height="1402" fetchpriority="high">
    <div class="sunlight"></div><i></i><i></i><i></i><i></i></div>`;
}

function hero() {
  return `<section class="hero" data-spotlight>${heroArtwork()}
    <div class="hero-copy"><div class="eyebrow">${icon('signal', 21)}Phòng thi mô phỏng</div>
      <h1>Thi thử ${titleAccent('TOEIC')}</h1>
      <div class="hero-facts">${Object.entries(sections).map(([key, section]) =>
        `<div><span class="section-icon ${key}">${icon(key === 'listening' ? 'headphones' : 'book', 22)}</span>
          <span><strong>${section.name}</strong>${section.count} câu · ${key === 'listening' ? 'khoảng ' : ''}${section.seconds / 60} phút</span></div>`).join('')}</div>
    </div></section>`;
}

function examCard(exam, unavailable, index) {
  const cover = index % 10;
  const minutes = Math.round((exam.listeningSeconds + exam.readingSeconds) / 60);
  return `<article class="panel exam-card" data-spotlight style="--order:${index}">
    <div class="cover" aria-hidden="true" style="--city-x:${(cover % 5) * 25}%;--city-y:${cover >= 5 ? 100 : 0}%"></div>
    <div class="exam-card-body">
      <h3>${escape(exam.title)}</h3>
      <div class="card-meta"><span>${icon('file', 16)}${exam.listeningQuestions.length + exam.readingQuestions.length} câu</span>
      <span>${icon('clock', 16)}≈ ${minutes} phút</span></div>
    </div>
    <button type="button" class="button start" data-action="prepare" data-id="${escape(exam.id)}" aria-label="Bắt đầu làm ${escape(exam.title)}" ${unavailable ? 'disabled' : ''}>Bắt đầu làm ${icon('arrow', 17)}</button>
  </article>`;
}

export function home(exams, errors, account, unfinished, layout = 'grid') {
  const available = exams.filter((exam) => !exam.archived);
  return `${header(account)}<main class="container home" data-scene="home">${hero()}
    <section class="exam-list" aria-labelledby="exam-list-title">
      <div class="section-heading"><h2 id="exam-list-title">Danh sách đề thi <span class="count">${available.length}</span></h2>
        <div class="layouts" role="group" aria-label="Kiểu hiển thị">${[['grid','Dạng lưới'],['list','Dạng danh sách']].map(([name,label]) =>
          `<button type="button" class="icon-button" data-action="layout" data-id="${name}" aria-pressed="${layout === name}" title="${label}" aria-label="${label}">${icon(name, 19)}</button>`).join('')}</div>
      </div>
      ${errors.map((error) => `<p class="notice">${escape(error)}</p>`).join('')}
      ${unfinished ? '<p class="notice" role="status">Bạn có bài thi chưa nộp. Hãy nộp bài trong tab đang làm, hoặc tải lại trang này nếu tab đó đã đóng.</p>' : ''}
      <div class="cards ${layout === 'list' ? 'rows' : ''}">${available.map((exam, index) => examCard(exam, unfinished, index)).join('')}</div>
      ${available.length ? '' : `<section class="panel empty-state">${icon('papers', 32)}<p>Chưa có đề thi.</p></section>`}
  </section></main>`;
}

export function examScreen({ exam, attempt, group, seconds, audioStatus, readingReview, documentUrl, allowReadingTest = false }) {
  const phase = attempt.phase;
  const listening = phase === 'listening';
  const sectionQuestions = listening ? exam.listeningQuestions : exam.readingQuestions;
  const count = sectionQuestions.filter(({ id }) => attempt.answers[id] !== undefined).length;
  const flagged = sectionQuestions.filter(({ id }) => attempt.marked[id]).length;
  const question = listening ? null : group?.questions.find(({ id }) => id === attempt.readingPosition) ?? group?.questions[0];
  const index = question ? sectionQuestions.findIndex(({ id }) => id === question.id) : 0;
  const navigable = !listening || exam.manualListening;
  const firstIndex = listening ? sectionQuestions.findIndex(({ id }) => id === group?.questions[0].id) : index;
  const previous = sectionQuestions[firstIndex - 1];
  const next = sectionQuestions[firstIndex + (listening ? group?.questions.length ?? 1 : 1)];
  const displayed = listening ? group?.questions ?? [] : [question];
  const intro = listening ? `<div class="exam-audio" id="audio-status">${audioContent(audioStatus)}</div>` : '';
  const skipToReading = allowReadingTest && exam.manualListening && listening && group === exam.listening.at(-1);
  const nextAction = skipToReading ? 'test-reading' : next ? 'jump' : 'review-nav';
  const nextLabel = skipToReading ? 'Sang Reading (test)' : !next && !listening ? 'Rà soát' : listening && group?.questions.length > 1 ? 'Nhóm tiếp' : 'Câu tiếp';
  const footer = navigable ? `<div class="question-footer"><button class="button secondary" data-action="jump" data-id="${previous?.id ?? ''}" ${previous ? '' : 'disabled'}>${icon('left', 17)}${listening && group?.questions.length > 1 ? 'Nhóm trước' : 'Câu trước'}</button><button class="button primary" data-action="${nextAction}" data-id="${next?.id ?? ''}" ${listening && !next && !skipToReading ? 'disabled' : ''}>${nextLabel}${icon('arrow', 17)}</button></div>` : '';
  const zoom = group?.image || group?.passages?.some((passage) => passage.image)
    ? `<button type="button" data-action="enlarge" class="icon-button enlarge" title="Phóng to hình" aria-label="Phóng to hình">${icon('zoom', 21)}</button>` : '';
  const questionPanel = `<section class="panel question-panel" aria-label="${exam.paper ? 'Phiếu trả lời' : 'Nội dung câu hỏi'}">
        ${group ? `<div class="question-head"><span class="tag tag-part">Part ${group.part}</span><h1>${parts[group.part].title}</h1>${zoom}${listening ? '' : `<button class="button secondary mark ${attempt.marked[question.id] ? 'marked' : ''}" data-action="mark" data-id="${question.id}" aria-pressed="${Boolean(attempt.marked[question.id])}">${icon('flag', 16)}${attempt.marked[question.id] ? 'Đã đánh dấu' : 'Đánh dấu'}</button>`}</div>${questionBody(group, displayed, attempt, exam.paper)}${footer}` : `<div class="test-intro"><span class="section-icon listening">${icon('headphones', 25)}</span><h1>Listening</h1><p>Câu hỏi sẽ xuất hiện theo bản ghi âm.</p></div>`}
      </section>`;
  return `<header class="topbar exam-top"><div class="header-inner">${brand(false)}<span class="exam-name">${escape(exam.title)} · ${escape(attempt.candidate)}</span>${button('Nộp bài', 'confirm-submit', 'primary compact exam-submit', 'check')}</div></header>
    <main class="container live-exam ${exam.paper ? 'live-paper' : exam.localMedia ? 'live-native' : ''}" data-scene="exam">
      <div class="exam-stage panel"><div class="stages"><div class="stage ${listening ? 'stage-active' : 'stage-done'}">${icon(listening ? 'headphones' : 'check', 19)}<span>Listening</span></div><div class="stage ${listening ? '' : 'stage-active'}">${icon('book', 19)}<span>Reading</span></div></div>
      <div class="time ${seconds <= 60 ? 'time-low' : ''}" id="timer" role="timer">${icon('clock', 19)}<strong>${clockText(seconds)}</strong></div></div>
      ${intro}
      <div class="exam-columns ${exam.paper ? 'paper-columns' : ''}">${exam.paper ? `${paperDocument(group, documentUrl)}<div class="paper-controls">${questionPanel}` : questionPanel}
      <aside class="panel navigator"><div class="navigator-title"><h2>${icon('grid', 18)}${navigable ? 'Bảng câu hỏi' : 'Tiến độ Listening'}</h2><span class="tag">${count}/${sectionQuestions.length}</span></div>
      <div class="progress" role="progressbar" aria-label="Số câu đã trả lời" aria-valuenow="${count}" aria-valuemax="${sectionQuestions.length}"><div style="width:${count / sectionQuestions.length * 100}%"></div></div>
      ${navigable ? `${listening ? `<p class="navigator-note paper-note">${icon('headphones', 15)} Chọn số câu theo audio đang nghe.</p>` : `<label class="review-filter"><input type="checkbox" data-action="toggle-review" ${readingReview ? 'checked' : ''}> Chỉ hiện câu trống hoặc đánh dấu (${sectionQuestions.length - count + sectionQuestions.filter(({ id }) => attempt.answers[id] !== undefined && attempt.marked[id]).length})</label>`}
      <div class="question-grid">${sectionQuestions.filter(({ id }) => !readingReview || attempt.answers[id] === undefined || attempt.marked[id]).map(({ id }) => `<button type="button" class="q-number ${attempt.answers[id] !== undefined ? 'answered' : ''} ${attempt.marked[id] ? 'flagged' : ''} ${displayed.some((item) => item.id === id) ? 'current' : ''}" data-action="jump" data-id="${id}" aria-label="Câu ${id}${attempt.answers[id] !== undefined ? ', đã trả lời' : ', chưa trả lời'}${attempt.marked[id] ? ', đã đánh dấu' : ''}" ${id === displayed[0]?.id ? 'aria-current="true"' : ''}>${id}</button>`).join('') || '<p>Đã trả lời hết các câu.</p>'}</div>
      <div class="nav-legend"><span><i class="legend-answer"></i>Đã trả lời</span>${listening ? '' : `<span><i class="legend-flag"></i>Đánh dấu (${flagged})</span>`}</div>` : `<div class="listening-parts">${Object.keys(parts).slice(0, 4).map((part) => `<div class="${group?.part === Number(part) ? 'part-active' : ''}"><span>Part ${part}</span><span>${parts[part].vietnamese}</span></div>`).join('')}</div><p class="navigator-note">${icon('lock', 15)} Câu hỏi tự chuyển theo audio.</p>`}
      </aside>${exam.paper ? '</div>' : ''}</div></main>`;
}

function paperDocument(group, documentUrl) {
  const page = group?.page ?? 1;
  const src = documentUrl ? `${escape(documentUrl)}#page=${page}&view=FitH` : '';
  const pages = Array.from({ length: group?.pageCount ?? 1 }, (_, offset) => page + offset);
  return `<section class="panel paper-document" data-file="${escape(documentUrl)}" data-page="${page}" aria-label="Đề thi PDF"><div class="paper-heading"><h2>Đề thi PDF</h2>${src ? `<span class="tag">Trang ${page}</span><a class="button secondary compact" href="${src}" target="_blank" rel="noopener">Mở PDF</a>` : ''}</div>
    ${src ? `<div class="paper-pages"><p class="paper-status" role="status">Đang mở trang đề…</p>${pages.map((number) => `<canvas hidden role="img" aria-label="Đề thi, trang ${number}" data-pdf-page="${number}"></canvas>`).join('')}<iframe hidden class="paper-frame" data-src="${src}&toolbar=0&navpanes=0" title="Đề thi, trang ${page}"></iframe></div>` : '<p class="paper-missing">Chọn hai tệp gốc để mở đề và phát audio.</p>'}</section>`;
}

export function audioContent(status) {
  if (status === 'blocked' || status === 'error' || status === 'recover') {
    const message = status === 'error' ? 'Không tải được audio.' : 'Cần bật lại âm thanh để tiếp tục.';
    return `<span class="audio-indicator">${icon('headphones', 17)}</span><span>${message}</span>${button('Bật audio', 'resume-audio', 'secondary compact', 'play')}`;
  }
  return `<span class="audio-indicator ${status === 'playing' ? 'audio-playing' : 'audio-loading'}">${icon('signal', 19)}</span><span>${status === 'playing' ? 'Audio đang phát' : 'Đang tải audio…'}</span><span class="audio-caption">Phát một lần</span>`;
}

function questionBody(group, questions, attempt, paper) {
  const questionImage = group.image ? `<img class="question-image" src="${escape(group.image)}" alt="${escape(group.imageAlt || 'Hình đi kèm câu hỏi')}">` : '';
  const passages = (group.passages ?? []).map((passage) => {
    const heading = passage.title ? `<h2>${escape(passage.title)}</h2>` : '';
    const paragraphs = (passage.paragraphs ?? []).map((paragraph) => `<p>${escape(paragraph)}</p>`).join('');
    const picture = passage.image ? `<img class="question-image" src="${escape(passage.image)}" alt="${escape(passage.imageAlt || 'Hình đi kèm đoạn đọc')}">` : '';
    if (passage.original && picture) {
      return `<figure class="passage-original">${picture}<figcaption class="visually-hidden">${heading}${paragraphs}</figcaption></figure>`;
    }
    return `<article class="passage">${heading}${paragraphs}${picture}</article>`;
  }).join('');
  const media = questionImage + passages;
  const lettersOnly = paper || group.part <= 2;
  return `<div class="question-body ${media && group.part >= 6 ? 'split-question' : ''}" lang="${paper ? 'vi' : 'en'}">${media ? `<div class="question-media">${media}</div>` : ''}<div class="question-items">${questions.map((question) => `<fieldset class="question" data-question="${question.id}"><legend>${paper ? `Câu ${question.id}` : `<span>${question.id}.</span> ${group.part <= 2 ? (group.part === 1 ? 'Choose the best description.' : 'Choose the best response.') : escape(question.prompt)}`}</legend>
    <div class="choices ${lettersOnly ? 'choices-inline' : ''}">${question.options.map((option, index) => `<label class="option"><input type="radio" name="question-${question.id}" value="${index}" ${attempt.answers[question.id] === index ? 'checked' : ''}><span class="letter">${letter(index)}</span>${lettersOnly ? '' : `<span>${escape(option)}</span>`}</label>`).join('')}</div></fieldset>`).join('')}</div></div>`;
}

const overview = (result) => {
  const { listening, reading } = result;
  return { correct: listening.correct + reading.correct, total: listening.total + reading.total, blank: listening.total + reading.total - listening.answered - reading.answered };
};

export function historyScreen(history, account, message) {
  const statuses = { restarted: 'Bài dở', interrupted: 'Tự nộp khi rời trang', timeout: 'Tự nộp khi hết giờ' };
  return `${header(account, 'history')}<main class="container subpage" data-scene="history">
    <div class="section-heading"><div class="eyebrow">${icon('history')}${escape(account.username)}</div><h1>Lịch sử làm bài <span class="count">${history.length}</span></h1></div>
    ${message ? `<p class="notice" role="status">${escape(message)}</p>` : ''}
    ${history.length ? `<section class="panel table-panel history-panel"><div class="table-scroll"><table><thead><tr><th>Đề thi</th><th>Thời điểm nộp</th><th>Số câu đúng</th><th></th></tr></thead><tbody>${history.map((result) => {
      const { correct, total } = overview(result);
      const status = statuses[result.reason];
      return `<tr><td><strong>${escape(result.title)}</strong>${status ? ` <span class="tag">${status}</span>` : ''}</td>
        <td><span class="submitted">${icon('calendar', 16)}${dateFormat.format(result.endedAt)}</span></td>
        <td><div class="mini-score"><strong>${correct}/${total}</strong><span><i style="width:${total ? correct / total * 100 : 0}%"></i></span></div></td>
        <td>${button('Xem bài', 'view-result', 'secondary compact', 'chevron', result.id)}</td></tr>`;
    }).join('')}</tbody></table></div></section>` : `<section class="panel empty-state"><div class="empty-icon">${icon('notes', 35)}</div><h2>Chưa có bài làm</h2><p>Kết quả sẽ xuất hiện ở đây sau khi bạn nộp bài.</p>${button('Chọn đề thi', 'home', 'primary', 'grid')}</section>`}
    </main>`;
}

function scorePanel(key, title, correct, total, caption) {
  const ratio = total ? Math.round(correct * 1000 / total) / 10 : 0;
  return `<div class="panel result-stat score-${key}">
    <div><h2>${icon(({total:'target', listening:'headphones', reading:'book'})[key], 20)}${title}</h2>
    <strong>${correct}<small>/${total}</small></strong><span>${caption}</span></div>
    <div class="score-ring"><svg viewBox="0 0 80 80" aria-hidden="true">
      <circle cx="40" cy="40" r="35"/><circle pathLength="100" cx="40" cy="40" r="35" stroke-dasharray="${ratio} 100"/>
    </svg>${ratio.toLocaleString('vi-VN')}%</div></div>`;
}

export function resultScreen(result, onlyMistakes, account) {
  const summary = overview(result);
  const questions = result.questions.filter(({ selected, correct }) => !onlyMistakes || selected !== correct);
  const status = result.reason === 'timeout' ? ' · Tự nộp khi hết giờ' : result.reason === 'interrupted' ? ' · Tự nộp khi rời trang' : '';
  return `${header(account, 'history')}<main class="container subpage" data-scene="result">${button('Về danh sách đề thi', 'home', 'secondary compact', 'left')}
    <div class="section-heading result-heading"><h1>Kết quả làm bài</h1><p>${escape(result.title)} · ${escape(result.candidate)} · <time>${dateFormat.format(result.endedAt)}</time>${status}</p></div>
    <div class="result-summary">
      ${scorePanel('total', 'Số câu đúng', summary.correct, summary.total, `${summary.blank} câu bỏ trống`)}
      ${['listening','reading'].map((key) => scorePanel(key, sections[key].name, result[key].correct, result[key].total, `${result[key].answered} câu đã trả lời`)).join('')}
    </div>
    <section class="panel result-detail"><div class="result-detail-head"><h2>Chi tiết đáp án</h2><label class="review-filter"><input type="checkbox" data-action="toggle-mistakes" ${onlyMistakes ? 'checked' : ''}> Chỉ hiện câu sai hoặc bỏ trống</label></div><div class="table-scroll"><table><thead><tr><th>Câu</th><th>Nội dung</th><th>Bạn chọn</th><th>Đáp án</th><th>Kết quả</th></tr></thead>
    <tbody>${questions.map((question) => {
      const correct = question.correct === question.selected;
      const label = (index) => index === null ? '—' : `${letter(index)}${question.part <= 2 || !question.prompt ? '' : `. ${escape(question.options[index])}`}`;
      return `<tr><td>${question.id}</td><td>${escape(question.prompt || parts[question.part].vietnamese)}</td><td data-label="Bạn chọn">${label(question.selected)}</td><td data-label="Đáp án">${label(question.correct)}</td><td><span class="tag ${correct ? 'tag-success' : question.selected === null ? '' : 'tag-wrong'}">${correct ? 'Đúng' : question.selected === null ? 'Bỏ trống' : 'Sai'}</span></td></tr>`;
    }).join('') || '<tr><td colspan="5">Bạn đã trả lời đúng tất cả các câu.</td></tr>'}</tbody></table></div></section></main>`;
}
