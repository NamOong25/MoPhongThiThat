import { icon } from './icons.js';
import { parts, sections } from './exams.js';
import { clockText } from './session.js';

export const letter = (value) => 'ABCD'[value] ?? '—';
export const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

const dateFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' });
const brand = (button = true) => `<${button ? 'button class="brand" data-action="home"' : 'div class="brand"'}><span class="brand-icon">${icon('logo', 22)}</span><span>TOEIC <span class="brand-subtitle">Phòng thi</span></span></${button ? 'button' : 'div'}>`;
const button = (text, action, variant = 'primary', symbol = '', id) => `<button type="button" class="button ${variant}" data-action="${action}"${id ? ` data-id="${escape(id)}"` : ''}>${symbol ? icon(symbol, 17) : ''}${text}</button>`;

export function header(view, account) {
  return `<header class="topbar"><div class="header-inner">${brand()}
    <nav aria-label="Điều hướng">${['home', 'history'].map((page) => `<button class="nav-tab ${view === page ? 'active' : ''}" ${view === page ? 'aria-current="page"' : ''} data-action="${page}">${icon(page === 'home' ? 'grid' : 'history', 17)}<span>${page === 'home' ? 'Đề thi' : 'Lịch sử'}</span></button>`).join('')}</nav>
    <div class="account-actions">${button('Kiểm tra âm thanh', 'sound', 'secondary sound-button', 'headphones')}
      ${account ? button('Đăng xuất', 'logout', 'secondary compact', 'logout') : ''}
    </div>
  </div></header>`;
}

export function heroArtwork() {
  return `<div class="hero-art" aria-hidden="true">
    <div class="art-glow"></div><div class="art-grid"></div><div class="art-ring ring-one"></div><div class="art-ring ring-two"></div><div class="art-ring ring-three"></div>
    <div class="art-stack"><div class="art-window">
      <div class="art-top"><span><i></i><i></i><i></i></span><span>TOEIC L&amp;R</span></div>
      <div class="art-content">
        <div class="art-title"><span class="art-icon">${icon('headphones', 24)}</span><strong>Listening</strong>${icon('signal', 24)}</div>
        <div class="art-answers"><div><b>A</b><i></i></div><div class="art-selected"><b>B</b><i></i>${icon('check', 15)}</div><div><b>C</b><i></i></div></div>
      </div>
    </div></div>
    <div class="art-clock">${icon('clock', 19)}<span>45:00</span></div>
    <div class="art-wave">${icon('signal', 26)}</div>
  </div>`;
}

function hero() {
  return `<section class="hero" data-spotlight><div class="hero-copy">
    <div class="hero-label"><span></span> PHÒNG THI MÔ PHỎNG</div>
    <h1>Thi thử TOEIC<span>Listening &amp; Reading</span></h1>
    <p>Làm quen với nhịp thi trên máy tính, từ phần nghe theo audio đến phần đọc có giới hạn thời gian.</p>
    <a href="#exams" class="button hero-button">Chọn đề thi ${icon('arrow', 18)}</a>
  </div>${heroArtwork()}</section>`;
}

function standardCard() {
  const rows = Object.entries(sections).map(([key, section]) => `<li><span class="section-icon ${key}">${icon(key === 'listening' ? 'headphones' : 'book', 21)}</span><div><strong>${section.name}</strong><span>${section.count} câu hỏi</span></div><strong>${section.seconds / 60} <small>phút</small></strong></li>`).join('');
  return `<aside class="panel standard"><div class="standard-title">${icon('chart', 21)}<h3>Cấu trúc bài thi</h3></div><ol>${rows}</ol><div class="standard-total"><span>Tổng thời gian làm bài</span><strong>120 phút</strong></div></aside>`;
}

function examCard(exam) {
  const demo = exam.mode === 'demo';
  return `<article class="panel exam-card" data-spotlight><span class="exam-card-icon ${demo ? '' : 'full-icon'}">${icon(demo ? 'file' : 'papers', 25)}</span>
    <div class="exam-card-body"><div class="card-title"><h3>${escape(exam.title)}</h3><span class="tag ${demo ? 'tag-demo' : ''}">${demo ? 'Đề mẫu' : 'Đủ 200 câu'}</span></div>
    <p>${exam.localMedia ? `${exam.paper ? 'Đề PDF' : 'Đề văn bản và hình ảnh'}, audio gốc và chấm điểm hai kỹ năng.` : demo ? 'Thử đủ 7 Part với câu hỏi mẫu và audio nghe.' : 'Bài thi Listening &amp; Reading với thời lượng đầy đủ.'}</p>
    <div class="card-meta"><span>${icon('file', 15)}${exam.listeningQuestions.length + exam.readingQuestions.length} câu</span><span>${icon('clock', 15)}${demo || exam.localMedia ? `Khoảng ${Math.ceil((exam.listeningSeconds + exam.readingSeconds) / 60)} phút` : '120 phút'}</span></div></div>
    <div class="exam-card-actions">
      ${button('Lịch sử làm trước đó', 'history', 'secondary', 'history', exam.id)}
      ${button('Bắt đầu làm', 'prepare', 'primary', 'play', exam.id)}
    </div></article>`;
}

export function home(exams, errors, account) {
  return `${header('home', account)}<main class="container home" data-scene="home">${hero()}<section id="exams" class="exam-list" aria-labelledby="exam-list-title">
    <div class="section-heading"><h2 id="exam-list-title">Danh sách đề thi</h2><p>Chọn một đề để bắt đầu làm bài.</p></div>
    <div class="home-columns"><div class="cards">${errors.map((error) => `<p class="notice">${escape(error)}</p>`).join('')}
    ${exams.map(examCard).join('')}
    ${exams.some(({ mode }) => mode === 'full') ? '' : `<article class="panel exam-card upcoming"><span class="exam-card-icon full-icon">${icon('lock', 22)}</span><div class="exam-card-body"><div class="card-title"><h3>Đề thi đầy đủ</h3></div><p>Chờ bổ sung đề thi và audio Listening.</p><div class="card-meta"><span>${icon('file', 15)}200 câu</span><span>${icon('clock', 15)}120 phút</span></div></div><span class="tag">Chưa có đề</span></article>`}
    </div>${standardCard()}</div>
  </section></main><footer class="container footer"><span>TOEIC Phòng thi</span><span>Luyện thi Listening &amp; Reading</span></footer>`;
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
  const questionPanel = `<section class="panel question-panel" aria-label="${exam.paper ? 'Phiếu trả lời' : 'Nội dung câu hỏi'}">
        ${group ? `<div class="question-head"><span class="tag tag-demo">Part ${group.part}</span><h1>${parts[group.part].title}</h1>${listening ? '' : `<button class="button secondary mark ${attempt.marked[question.id] ? 'marked' : ''}" data-action="mark" data-id="${question.id}" aria-pressed="${Boolean(attempt.marked[question.id])}">${icon('flag', 16)}${attempt.marked[question.id] ? 'Đã đánh dấu' : 'Đánh dấu'}</button>`}</div>${questionBody(group, displayed, attempt, exam.paper)}${footer}` : `<div class="test-intro"><span class="section-icon listening">${icon('headphones', 25)}</span><h1>Listening</h1><p>Câu hỏi sẽ xuất hiện theo bản ghi âm.</p></div>`}
      </section>`;
  return `<header class="topbar exam-top"><div class="header-inner">${brand(false)}<span class="exam-name">${escape(exam.title)} · ${escape(attempt.candidate)}</span>${button('Về danh sách', 'leave', 'secondary leave', 'left')}</div></header>
    <main class="container live-exam ${exam.paper ? 'live-paper' : exam.localMedia ? 'live-native' : ''}" data-scene="exam">
      <div class="exam-stage panel"><div class="stages"><div class="stage ${listening ? 'stage-active' : 'stage-done'}">${icon(listening ? 'headphones' : 'check', 19)}<span>Listening</span></div><div class="stage ${listening ? '' : 'stage-active'}">${icon('book', 19)}<span>Reading</span></div></div>
      <div class="time ${seconds <= 60 ? 'time-low' : ''}" id="timer" role="timer">${icon('clock', 19)}<strong>${clockText(seconds)}</strong></div></div>
      ${intro}
      <div class="exam-columns ${exam.paper ? 'paper-columns' : ''}">${exam.paper ? `${paperDocument(group, documentUrl)}<div class="paper-controls">${questionPanel}` : questionPanel}
      <aside class="panel navigator"><div class="navigator-title"><h2>${navigable ? 'Bảng câu hỏi' : 'Tiến độ Listening'}</h2><span class="tag">${count}/${sectionQuestions.length}</span></div>
      <div class="progress" role="progressbar" aria-label="Số câu đã trả lời" aria-valuenow="${count}" aria-valuemax="${sectionQuestions.length}"><div style="width:${count / sectionQuestions.length * 100}%"></div></div>
      ${navigable ? `${listening ? `<p class="navigator-note paper-note">${icon('headphones', 15)} Chọn số câu theo audio đang nghe.</p>` : `<label class="review-filter"><input type="checkbox" data-action="toggle-review" ${readingReview ? 'checked' : ''}> Chỉ hiện câu trống hoặc đánh dấu (${sectionQuestions.length - count + sectionQuestions.filter(({ id }) => attempt.answers[id] !== undefined && attempt.marked[id]).length})</label>`}
      <div class="question-grid">${sectionQuestions.filter(({ id }) => !readingReview || attempt.answers[id] === undefined || attempt.marked[id]).map(({ id }) => `<button type="button" class="q-number ${attempt.answers[id] !== undefined ? 'answered' : ''} ${attempt.marked[id] ? 'flagged' : ''} ${displayed.some((item) => item.id === id) ? 'current' : ''}" data-action="jump" data-id="${id}" aria-label="Câu ${id}${attempt.answers[id] !== undefined ? ', đã trả lời' : ', chưa trả lời'}${attempt.marked[id] ? ', đã đánh dấu' : ''}" ${id === displayed[0]?.id ? 'aria-current="true"' : ''}>${id}</button>`).join('') || '<p>Đã trả lời hết các câu.</p>'}</div>
      <div class="nav-legend"><span><i class="legend-answer"></i>Đã trả lời</span>${listening ? '' : `<span><i class="legend-flag"></i>Đánh dấu (${flagged})</span>`}</div>${listening ? '' : button('Nộp bài', 'confirm-submit', 'primary submit-button', 'check')}` : `<div class="listening-parts">${Object.keys(parts).slice(0, 4).map((part) => `<div class="${group?.part === Number(part) ? 'part-active' : ''}"><span>Part ${part}</span><span>${parts[part].vietnamese}</span></div>`).join('')}</div><p class="navigator-note">${icon('lock', 15)} Câu hỏi tự chuyển theo audio.</p>`}
      </aside>${exam.paper ? '</div>' : ''}</div></main>`;
}

function paperDocument(group, documentUrl) {
  const page = group?.page ?? 1;
  const src = documentUrl ? `${escape(documentUrl)}#page=${page}&view=FitH` : '';
  const pages = Array.from({ length: group?.pageCount ?? 1 }, (_, offset) => page + offset);
  return `<section class="panel paper-document" data-file="${escape(documentUrl)}" data-page="${page}" aria-label="Đề thi PDF"><div class="paper-heading"><h2>Đề thi PDF</h2>${src ? `<span class="tag">Trang ${page}</span><a class="button secondary compact" href="${src}" target="_blank" rel="noopener">Mở PDF</a>` : button('Chọn tệp đề thi', 'choose-paper', 'secondary compact', 'file')}</div>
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

export function historyScreen(history, exam, account, message) {
  return `${header('history', account)}<main class="container subpage" data-scene="history"><div class="section-heading"><h1>Lịch sử làm bài</h1><p>${exam ? escape(exam.title) : `Các lượt thi của ${escape(account?.username)}.`}</p></div>
    ${message ? `<p class="notice" role="status">${escape(message)}</p>` : ''}
    ${history.length ? `<section class="panel table-panel"><div class="table-scroll"><table><thead><tr><th>Đề thi</th><th>Người làm bài</th><th>Thời điểm lưu</th><th>Số câu đúng</th><th></th></tr></thead><tbody>${history.map((result) => {
      const summary = overview(result);
      return `<tr><td><strong>${escape(result.title)}</strong>${result.reason === 'restarted' ? ' <span class="tag">Bài dở</span>' : ''}</td><td>${escape(result.candidate)}</td><td>${dateFormat.format(result.endedAt)}</td><td><strong>${summary.correct}/${summary.total}</strong></td><td><button class="button secondary compact" data-action="result" data-id="${escape(result.id)}">Xem bài ${icon('chevron', 15)}</button></td></tr>`;
    }).join('')}</tbody></table></div></section>` : `<section class="panel empty-state"><span class="exam-card-icon">${icon('history', 27)}</span><h2>Chưa có bài làm đã lưu</h2><p>Kết quả sẽ xuất hiện ở đây sau khi bạn hoàn thành bài thi.</p>${button('Chọn đề thi', 'home', 'primary', 'grid')}</section>`}</main>`;
}

export function resultScreen(result, onlyMistakes, historyExamId, account) {
  const summary = overview(result);
  const questions = result.questions.filter(({ selected, correct }) => !onlyMistakes || selected !== correct);
  const status = result.reason === 'timeout' ? ' · Tự nộp khi hết giờ' : result.reason === 'restarted' ? ' · Bài dở lưu khi bắt đầu lượt mới' : '';
  return `${header('history', account)}<main class="container subpage" data-scene="result">${button('Lịch sử làm bài', 'history', 'secondary compact', 'left', historyExamId)}
    <div class="section-heading result-heading"><h1>Kết quả làm bài</h1><p>${escape(result.title)} · ${escape(result.candidate)} · ${dateFormat.format(result.endedAt)}${status}</p></div>
    <div class="result-summary"><div class="panel result-stat score-total"><span><i class="result-icon">${icon('target', 18)}</i>Số câu đúng</span><strong>${summary.correct}<small>/${summary.total}</small></strong><span>${summary.blank} câu bỏ trống</span></div>${['listening', 'reading'].map((key) => `<div class="panel result-stat score-${key}"><span><i class="result-icon">${icon(key === 'listening' ? 'headphones' : 'book', 18)}</i>${sections[key].name}</span><strong>${result[key].correct}<small>/${result[key].total}</small></strong><span>${result[key].answered} câu đã trả lời</span></div>`).join('')}</div>
    <section class="panel result-detail"><div class="result-detail-head"><h2>Chi tiết đáp án</h2><label class="review-filter"><input type="checkbox" data-action="toggle-mistakes" ${onlyMistakes ? 'checked' : ''}> Chỉ hiện câu sai hoặc bỏ trống</label></div><div class="table-scroll"><table><thead><tr><th>Câu</th><th>Nội dung</th><th>Bạn chọn</th><th>Đáp án</th><th>Kết quả</th></tr></thead>
    <tbody>${questions.map((question) => {
      const correct = question.correct === question.selected;
      const label = (index) => index === null ? '—' : `${letter(index)}${question.part <= 2 || !question.prompt ? '' : `. ${escape(question.options[index])}`}`;
      return `<tr><td>${question.id}</td><td>${escape(question.prompt || parts[question.part].vietnamese)}</td><td>${label(question.selected)}</td><td>${label(question.correct)}</td><td><span class="tag ${correct ? 'tag-demo' : question.selected === null ? '' : 'tag-wrong'}">${correct ? 'Đúng' : question.selected === null ? 'Bỏ trống' : 'Sai'}</span></td></tr>`;
    }).join('') || '<tr><td colspan="5">Bạn đã trả lời đúng tất cả các câu.</td></tr>'}</tbody></table></div></section></main>`;
}
