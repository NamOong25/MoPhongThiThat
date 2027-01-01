import { icon } from './icons.js';
import { DEFAULT_EXAM_YEAR, parts, sections } from './exams.js';
import { clockText, estimatedSectionScore } from './session.js';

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

export function header(account, active = 'home') {
  return `<header class="topbar"><div class="header-inner">${brand()}
    <nav aria-label="Điều hướng">
      ${[['home','grid','Đề thi'], ['history','history','Lịch sử'], ['practice','headphones','Ôn Listening']].map(([action, symbol, text]) =>
        `<button type="button" class="nav-tab" data-action="${action}" ${active === action ? 'aria-current="page"' : ''}>${icon(symbol, 19)}${text}</button>`).join('')}
    </nav>
    <div class="account-actions">
      <button type="button" data-action="sound" class="button secondary sound-button" aria-label="Kiểm tra âm thanh" title="Kiểm tra âm thanh">${icon('headphones', 20)}<span>Kiểm tra âm thanh</span></button>
      ${account ? identity(account.username) : ''}
    </div>
  </div></header>`;
}

export const titleAccent = (text) => `<span class="accent">${text}<svg aria-hidden="true" viewBox="0 0 150 12" preserveAspectRatio="none"><path pathLength="1" d="M3 9Q69 -1 147 5" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="5"/></svg></span>`;

export function heroArtwork(photo = 'login-collage.webp') {
  return `<div class="sky" aria-hidden="true"><img src="/studio/${photo}" alt="" fetchpriority="high">
    <div class="sunlight"></div><i></i><i></i><i></i><i></i></div>`;
}

function hero() {
  return `<section class="hero" data-spotlight>${heroArtwork('hvl-stage.webp')}
    <div class="hero-copy"><div class="eyebrow">${icon('signal', 21)}Phòng thi mô phỏng</div>
      <h1>Thi thử ${titleAccent('TOEIC')}</h1>
      <div class="hero-facts">${Object.entries(sections).map(([key, section]) =>
        `<div><span class="section-icon ${key}">${icon(key === 'listening' ? 'headphones' : 'book', 22)}</span>
          <span><strong>${section.name}</strong>${section.count} câu · ${key === 'listening' ? 'khoảng ' : ''}${section.seconds / 60} phút</span></div>`).join('')}</div>
    </div></section>`;
}

function examCard(exam, unavailable, index) {
  const minutes = Math.round((exam.listeningSeconds + exam.readingSeconds) / 60);
  return `<article class="panel exam-card" data-spotlight style="--order:${index}">
    <div class="cover" aria-hidden="true"></div>
    <div class="exam-card-body">
      <h3>${escape(exam.title)}</h3>
      <div class="card-meta"><span>${icon('file', 16)}${exam.listeningQuestions.length + exam.readingQuestions.length} câu</span>
      <span>${icon('clock', 16)}≈ ${minutes} phút</span></div>
    </div>
    <button type="button" class="button start" data-action="prepare" data-id="${escape(exam.id)}" aria-label="Bắt đầu làm ${escape(exam.title)}" ${unavailable ? 'disabled' : ''}>Bắt đầu làm ${icon('arrow', 17)}</button>
  </article>`;
}

export function home(exams, errors, account, unfinished, layout = 'grid', year = DEFAULT_EXAM_YEAR) {
  const available = exams.filter(exam => !exam.archived && exam.id.startsWith(`ets-${year}-`));
  return `${header(account)}<main class="container home" data-scene="home">${hero()}
    <section class="exam-list" aria-labelledby="exam-list-title">
      <div class="section-heading"><h2 id="exam-list-title">Danh sách đề thi <span class="count">${available.length}</span></h2>
        <div class="exam-list-actions"><div class="year-switch" role="group" aria-label="Bộ đề ETS">${['2022','2027'].map(value => `<button type="button" data-action="exam-year" data-id="${value}" aria-pressed="${year === value}">ETS ${value}</button>`).join('')}</div><div class="layouts" role="group" aria-label="Kiểu hiển thị">${[['grid','Dạng lưới'],['list','Dạng danh sách']].map(([name,label]) =>
          `<button type="button" class="icon-button" data-action="layout" data-id="${name}" aria-pressed="${layout === name}" title="${label}" aria-label="${label}">${icon(name, 19)}</button>`).join('')}</div></div>
      </div>
      ${errors.map((error) => `<p class="notice">${escape(error)}</p>`).join('')}
      ${unfinished ? '<p class="notice" role="status">Bạn có bài thi chưa nộp. Hãy nộp bài trong tab đang làm, hoặc tải lại trang này nếu tab đó đã đóng.</p>' : ''}
      <div class="cards ${layout === 'list' ? 'rows' : ''}">${available.map((exam, index) => examCard(exam, unfinished, index)).join('')}</div>
      ${available.length ? '' : `<section class="panel empty-state">${icon('papers', 32)}<p>Chưa có đề thi.</p></section>`}
  </section></main>`;
}

const partInstructions = {
  1: 'Nghe bốn câu mô tả và chọn câu phù hợp nhất với hình ảnh.',
  2: 'Nghe câu hỏi hoặc câu nói và chọn một trong ba lời đáp.',
  3: 'Đọc ba câu hỏi của nhóm hiện tại, nghe hội thoại và chọn đáp án.',
  4: 'Đọc ba câu hỏi của nhóm hiện tại, nghe bài nói và chọn đáp án.',
  5: 'Chọn từ hoặc cụm từ thích hợp để hoàn thành câu.',
  6: 'Đọc đoạn văn và chọn đáp án thích hợp cho chỗ trống.',
  7: 'Đọc văn bản và chọn đáp án chính xác nhất.',
};

export function volumeControl(volume, label = 'Âm lượng') {
  return `<label class="volume-control">${icon('volume', 19)}<span>${label}</span><input type="range" data-volume min="0" max="100" step="5" value="${Math.round(volume * 100)}" aria-label="Âm lượng phát"><output>${Math.round(volume * 100)}%</output></label>`;
}

export function examScreen({ exam, attempt, group, seconds, audioStatus, readingReview, documentUrl, volume = 1, listeningPart = 1 }) {
  const phase = attempt.phase;
  const listening = phase === 'listening';
  const sectionQuestions = listening ? exam.listeningQuestions : exam.readingQuestions;
  const count = sectionQuestions.filter(({ id }) => attempt.answers[id] !== undefined).length;
  const flagged = sectionQuestions.filter(({ id }) => attempt.marked[id]).length;
  const question = listening ? null : group?.questions.find(({ id }) => id === attempt.readingPosition) ?? group?.questions[0];
  const index = question ? sectionQuestions.findIndex(({ id }) => id === question.id) : 0;
  const navigable = !listening;
  const previous = sectionQuestions[index - 1];
  const next = sectionQuestions[index + 1];
  const displayed = listening ? group?.questions ?? [] : [question];
  const intro = listening ? `<div class="exam-audio" id="audio-status">${audioContent(audioStatus)}</div>` : '';
  const nextAction = next ? 'jump' : 'review-nav';
  const footer = navigable ? `<div class="question-footer"><button class="button secondary" data-action="jump" data-id="${previous?.id ?? ''}" ${previous ? '' : 'disabled'}>${icon('left', 17)}Back · Câu trước</button><button class="button primary" data-action="${nextAction}" data-id="${next?.id ?? ''}">${next ? 'Next · Câu tiếp' : 'Review · Rà soát'}${icon('arrow', 17)}</button></div>` : '';
  const zoom = group?.image || group?.passages?.some((passage) => passage.image) || displayed.some(question => question?.scan)
    ? `<button type="button" data-action="enlarge" class="icon-button enlarge" title="Phóng to hình" aria-label="Phóng to hình">${icon('zoom', 21)}</button>` : '';
  const questionPanel = `<section class="panel question-panel" aria-label="${exam.paper ? 'Phiếu trả lời' : 'Nội dung câu hỏi'}">
        ${group ? `<div class="question-head"><span class="tag tag-part">Part ${group.part}</span><h1>${parts[group.part].title}</h1>${listening ? `<span class="question-range">Câu ${displayed[0].id}${displayed.length > 1 ? '–' + displayed.at(-1).id : ''}</span>` : ''}${zoom}${listening ? '' : `<button class="button secondary mark ${attempt.marked[question.id] ? 'marked' : ''}" data-action="mark" data-id="${question.id}" aria-pressed="${Boolean(attempt.marked[question.id])}">${icon('flag', 16)}${attempt.marked[question.id] ? 'Đã đánh dấu' : 'Mark for review'}</button>`}</div><p class="part-instruction">${partInstructions[group.part]}</p>${questionBody(group, displayed, attempt, exam.paper)}${footer}` : `<div class="test-intro"><span class="section-icon listening">${icon('headphones', 25)}</span><span class="tag tag-part">Part ${listeningPart}</span><h1>${parts[listeningPart].title}</h1><p>${partInstructions[listeningPart]}</p><p class="intro-wait">Đang nghe hướng dẫn hoặc chuyển câu. Câu hỏi sẽ tự xuất hiện theo audio.</p></div>`}
      </section>`;
  return `<header class="topbar exam-top"><div class="header-inner">${brand(false)}<span class="exam-name">${escape(exam.title)} · ${escape(attempt.candidate)}</span><div class="exam-top-actions">${listening ? volumeControl(volume) : `${button('Review', 'review-nav', 'secondary compact', 'grid')}${button('Finish test · Nộp bài', 'confirm-submit', 'primary compact exam-submit', 'check')}`}${button('Thoát', 'confirm-exit', 'secondary compact exam-exit', 'logout')}</div></div></header>
    <main class="container live-exam ${listening ? 'phase-listening' : 'phase-reading'} ${exam.paper ? 'live-paper' : (exam.localMedia || exam.scan) ? 'live-native' : ''}" data-scene="exam">
      <div class="exam-stage panel"><div class="stages"><div class="stage ${listening ? 'stage-active' : 'stage-done'}">${icon(listening ? 'headphones' : 'check', 19)}<span>Listening</span></div><div class="stage ${listening ? '' : 'stage-active'}">${icon('book', 19)}<span>Reading</span></div></div>
      <div class="time ${seconds <= 60 ? 'time-low' : ''}" id="timer" role="timer" aria-label="${listening ? 'Thời lượng audio còn lại' : 'Thời gian Reading còn lại'}">${icon('clock', 19)}<strong>${clockText(seconds)}</strong></div></div>
      ${intro}
      <div class="exam-columns ${exam.paper ? 'paper-columns' : ''}">${exam.paper ? `${paperDocument(group, documentUrl)}<div class="paper-controls">${questionPanel}` : questionPanel}
      <aside class="panel navigator"><div class="navigator-title"><h2>${icon('grid', 18)}${navigable ? 'Bảng câu hỏi' : 'Tiến độ Listening'}</h2><span class="tag">${count}/${sectionQuestions.length}</span></div>
      <div class="progress" role="progressbar" aria-label="Số câu đã trả lời" aria-valuenow="${count}" aria-valuemax="${sectionQuestions.length}"><div style="width:${count / sectionQuestions.length * 100}%"></div></div>
      ${navigable ? `${listening ? `<p class="navigator-note paper-note">${icon('headphones', 15)} Chọn số câu theo audio đang nghe.</p>` : `<label class="review-filter"><input type="checkbox" data-action="toggle-review" ${readingReview ? 'checked' : ''}> Chỉ hiện câu trống hoặc đánh dấu (${sectionQuestions.length - count + sectionQuestions.filter(({ id }) => attempt.answers[id] !== undefined && attempt.marked[id]).length})</label>`}
      <div class="question-grid">${sectionQuestions.filter(({ id }) => !readingReview || attempt.answers[id] === undefined || attempt.marked[id]).map(({ id }) => `<button type="button" class="q-number ${attempt.answers[id] !== undefined ? 'answered' : ''} ${attempt.marked[id] ? 'flagged' : ''} ${displayed.some((item) => item.id === id) ? 'current' : ''}" data-action="jump" data-id="${id}" aria-label="Câu ${id}${attempt.answers[id] !== undefined ? ', đã trả lời' : ', chưa trả lời'}${attempt.marked[id] ? ', đã đánh dấu' : ''}" ${id === displayed[0]?.id ? 'aria-current="true"' : ''}>${id}</button>`).join('') || '<p>Đã trả lời hết các câu.</p>'}</div>
      <div class="nav-legend"><span><i class="legend-answer"></i>Đã trả lời</span><span><i class="legend-flag"></i>Đánh dấu (${flagged})</span></div><div class="reading-summary"><span>Đã trả lời <strong>${count}</strong></span><span>Bỏ trống <strong>${sectionQuestions.length - count}</strong></span></div>` : `<div class="listening-parts">${Object.keys(parts).slice(0, 4).map((part) => `<div class="${listeningPart === Number(part) ? 'part-active' : ''}"><span>Part ${part}</span><span>${parts[part].vietnamese}</span></div>`).join('')}</div><p class="navigator-note">${icon('lock', 15)} Không chuyển câu, tua audio hoặc sửa nhóm trước.</p>`}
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
    const message = status === 'error' ? 'Lỗi phát âm thanh. Hãy thử khôi phục.' : 'Trình duyệt cần cho phép phát âm thanh.';
    return `<span class="audio-indicator">${icon('headphones', 17)}</span><span>${message}</span>${button('Khôi phục âm thanh', 'resume-audio', 'secondary compact', 'play')}`;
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
  const lettersOnly = paper || group.part <= 2 || questions.some(question => question.scan);
  return `<div class="question-body ${media && group.part >= 3 ? 'split-question' : ''} ${group.part >= 3 && group.part <= 4 ? 'listening-group' : ''}" lang="${paper ? 'vi' : 'en'}">${media ? `<div class="question-media">${media}</div>` : ''}<div class="question-items">${questions.map((question) => `<fieldset class="question" data-question="${question.id}"><legend>${paper || question.scan ? `Câu ${question.id}` : `<span>${question.id}.</span> ${group.part <= 2 ? (group.part === 1 ? 'Choose the best description.' : 'Choose the best response.') : escape(question.prompt)}`}</legend>
    ${question.scan ? `<img class="scan-question" src="${escape(question.scan)}" alt="Câu ${question.id} và các lựa chọn trong đề gốc">` : ''}
    <div class="choices ${lettersOnly ? 'choices-inline' : ''}">${question.options.map((option, index) => `<label class="option"><input type="radio" name="question-${question.id}" value="${index}" ${attempt.answers[question.id] === index ? 'checked' : ''}><span class="letter">${letter(index)}</span>${lettersOnly ? '' : `<span>${escape(option)}</span>`}</label>`).join('')}</div></fieldset>`).join('')}</div></div>`;
}

export function readingReviewBody(exam, attempt, filter = 'all') {
  const questions = exam.readingQuestions;
  const answered = questions.filter(({ id }) => attempt.answers[id] !== undefined).length;
  const marked = questions.filter(({ id }) => attempt.marked[id]).length;
  const matches = ({ id }) => filter === 'blank' ? attempt.answers[id] === undefined : filter === 'marked' ? attempt.marked[id] : true;
  return `<div class="review-overview"><div><strong>${answered}</strong><span>Đã trả lời</span></div><div><strong>${questions.length - answered}</strong><span>Bỏ trống</span></div><div><strong>${marked}</strong><span>Đánh dấu</span></div></div>
    <div class="review-tabs" role="group" aria-label="Lọc câu hỏi">${[['all','Tất cả'],['blank','Chưa trả lời'],['marked','Đánh dấu']].map(([value,label]) => `<button type="button" class="button secondary compact" data-action="review-filter" data-id="${value}" aria-pressed="${filter === value}">${label}</button>`).join('')}</div>
    <div class="review-groups">${[5,6,7].map(part => {
      const items = questions.filter(q => q.part === part && matches(q));
      return items.length ? `<section><h3>Part ${part}</h3><div class="question-grid review-grid">${items.map(({id}) => `<button type="button" class="q-number ${attempt.answers[id] !== undefined ? 'answered' : ''} ${attempt.marked[id] ? 'flagged' : ''} ${attempt.readingPosition === id ? 'current' : ''}" data-action="review-jump" data-id="${id}" aria-label="Câu ${id}, ${attempt.answers[id] !== undefined ? 'đã trả lời' : 'bỏ trống'}${attempt.marked[id] ? ', đánh dấu' : ''}">${id}</button>`).join('')}</div></section>` : '';
    }).join('') || '<p>Không có câu nào trong bộ lọc này.</p>'}</div>
    <div class="dialog-actions"><button class="button secondary" data-action="close">Về bài thi</button><button class="button primary" data-action="confirm-submit">Finish test · Nộp bài ${icon('check',17)}</button></div>`;
}

const overview = (result) => {
  const { listening, reading } = result;
  return { correct: listening.correct + reading.correct, total: listening.total + reading.total, blank: listening.total + reading.total - listening.answered - reading.answered };
};

export function historyScreen(history, account, message, year = 'all') {
  const statuses = { restarted: 'Bài dở', interrupted: 'Tự nộp do gián đoạn', timeout: 'Tự nộp khi hết giờ', exited: 'Thoát sớm' };
  const entries = year === 'all' ? history : history.filter(result => result.examId?.startsWith(`ets-${year}-`));
  const latest = entries[0];
  const listening = estimatedSectionScore(latest?.listening);
  const reading = estimatedSectionScore(latest?.reading);
  const summary = listening !== null && reading !== null ? `<section class="history-summary" aria-label="Điểm ước tính bài gần nhất">
      <div class="panel history-metric history-metric-total"><span>${icon('target', 19)}Điểm ước tính gần nhất</span><strong>${listening + reading}<small>/990</small></strong></div>
      <div class="panel history-metric"><span>${icon('headphones', 19)}Listening</span><strong>${listening}<small>/495</small></strong></div>
      <div class="panel history-metric"><span>${icon('book', 19)}Reading</span><strong>${reading}<small>/495</small></strong></div>
    </section><p class="history-estimate-note">Điểm tham khảo theo quy đổi tuyến tính, không phải điểm chuẩn hóa chính thức của ETS.</p>` : '';
  return `${header(account, 'history')}<main class="container subpage" data-scene="history">
    <div class="section-heading history-heading"><div><h1>Lịch sử làm bài <span class="count">${entries.length}</span></h1><p>Kết quả và lời giải từng đề thi của bạn.</p></div>
      <div class="year-switch history-year-switch" role="group" aria-label="Lọc lịch sử theo bộ đề">${[['all','Tất cả'],['2022','ETS 2022'],['2027','ETS 2027']].map(([value,label]) => `<button type="button" data-action="history-year" data-id="${value}" aria-pressed="${year === value}">${label}</button>`).join('')}</div></div>
    ${message ? `<p class="notice" role="status">${escape(message)}</p>` : ''}
    ${summary}
    ${entries.length ? `<section class="panel table-panel history-panel"><div class="table-scroll"><table><thead><tr><th>Đề thi</th><th>Thời điểm nộp</th><th>Số câu đúng</th><th></th></tr></thead><tbody>${entries.map((result) => {
      const { correct, total } = overview(result);
      const status = statuses[result.reason];
      return `<tr><td><strong>${escape(result.title)}</strong>${status ? ` <span class="tag">${status}</span>` : ''}<span class="history-section-scores">Listening ${result.listening.correct}/${result.listening.total} · Reading ${result.reading.correct}/${result.reading.total}</span></td>
        <td><span class="submitted">${icon('calendar', 16)}${dateFormat.format(result.endedAt)}</span></td>
        <td><div class="mini-score"><strong>${correct}/${total}</strong><span><i style="width:${total ? correct / total * 100 : 0}%"></i></span></div></td>
        <td><div class="history-actions">${/^ets-2027-test-(10|[1-9])$/.test(result.examId) ? button('Xem lời giải PDF', 'view-solutions', 'secondary compact solution-button', 'book', result.id) : ''}${button('Xem bài', 'view-result', 'secondary compact', 'chevron', result.id)}</div></td></tr>`;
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

export function resultQuestionStatus(question) {
  if (question.selected == null) return 'blank';
  return question.selected === question.correct ? 'correct' : 'wrong';
}

const resultStatuses = {
  correct: { label: 'Đúng', symbol: 'check' },
  wrong: { label: 'Sai', symbol: 'close' },
  blank: { label: 'Bỏ trống', symbol: null },
};

function resultStatusMark(status) {
  const { symbol } = resultStatuses[status];
  return symbol ? icon(symbol, 12) : '<span class="result-blank-mark" aria-hidden="true"></span>';
}

function resultGrid(result, onlyMistakes) {
  const questions = result.questions;
  const totals = Object.fromEntries(Object.keys(resultStatuses).map(status => [status, questions.filter(q => resultQuestionStatus(q) === status).length]));
  return `<section class="panel result-detail">
    <div class="result-detail-head"><div><h2>Chi tiết đáp án</h2><p class="result-grid-instruction">Chọn ô câu hỏi để xem lại nội dung và đáp án.</p></div><label class="review-filter"><input type="checkbox" data-action="toggle-mistakes" ${onlyMistakes ? 'checked' : ''}> Chỉ hiện câu sai hoặc bỏ trống</label></div>
    <div class="result-legend" aria-label="Chú thích kết quả">${Object.entries(resultStatuses).map(([status, { label }]) => `<span class="result-legend-item"><span class="result-cell result-${status} result-swatch" aria-hidden="true">${resultStatusMark(status)}</span>${label} <strong>${totals[status]}</strong></span>`).join('')}</div>
    <div class="result-grid-columns">${[
      { name: 'Listening', key: 'listening', symbol: 'headphones', parts: [1,2,3,4] },
      { name: 'Reading', key: 'reading', symbol: 'book', parts: [5,6,7] }
    ].map(section => `<section class="result-grid-section" aria-label="${section.name}">
      <div class="result-grid-heading"><span class="section-icon ${section.key}">${icon(section.symbol, 19)}</span><h3>${section.name}</h3><strong>${result[section.key].correct}/${result[section.key].total}</strong></div>
      ${section.parts.map(part => {
        const all = questions.filter(q => q.part === part);
        if (!all.length) return '';
        const shown = all.filter(q => !onlyMistakes || resultQuestionStatus(q) !== 'correct');
        const correct = all.filter(q => resultQuestionStatus(q) === 'correct').length;
        return `<div class="result-grid-part"><div class="result-part-heading"><h4>Part ${part} <span>${parts[part].title}</span></h4><span>${correct}/${all.length} đúng</span></div>
          ${shown.length ? `<div class="result-question-grid">${shown.map(question => {
            const status = resultQuestionStatus(question);
            const label = resultStatuses[status].label;
            return `<button type="button" class="result-cell result-${status}" data-action="result-question" data-id="${question.id}" title="Câu ${question.id} — ${label}" aria-label="Câu ${question.id}, ${label}"><span>${question.id}</span>${resultStatusMark(status)}</button>`;
          }).join('')}</div>` : '<p class="result-part-empty">Đã trả lời đúng tất cả.</p>'}</div>`;
      }).join('')}
    </section>`).join('')}</div></section>`;
}

export function resultQuestionBody(result, questionId, exam, onlyMistakes = false, documentUrl) {
  const stored = result.questions.find(question => question.id === questionId);
  if (!stored) return '';
  const group = [...(exam?.listening ?? []), ...(exam?.reading ?? [])].find(group => group.questions.some(question => question.id === questionId));
  const current = group?.questions.find(question => question.id === questionId);
  // Older saved results sometimes contain only A/B/C/D. Keep their grading,
  // but recover the question text and answer choices from the loaded exam.
  const question = { ...current, ...stored, prompt: stored.prompt || current?.prompt,
    options: stored.prompt ? stored.options ?? current?.options : current?.options ?? stored.options };
  const status = resultQuestionStatus(question);
  const { label } = resultStatuses[status];
  const options = question.options ?? (question.part === 2 ? ['A','B','C'] : ['A','B','C','D']);
  const image = (url, alt) => url ? `<img src="${escape(url)}" alt="${escape(alt ?? 'Hình đi kèm câu hỏi')}" loading="lazy">` : '';
  const context = image(group?.image, group?.imageAlt) + (group?.passages ?? []).map(passage => {
    if (passage.original && passage.image) return `<figure>${image(passage.image, passage.imageAlt || 'Đoạn đọc gốc')}</figure>`;
    return `<article class="result-passage">${passage.title ? `<h3>${escape(passage.title)}</h3>` : ''}${(passage.paragraphs ?? []).map(p => `<p>${escape(p)}</p>`).join('')}${image(passage.image, passage.imageAlt)}</article>`;
  }).join('');
  const shown = result.questions.filter(q => !onlyMistakes || resultQuestionStatus(q) !== 'correct');
  const position = shown.findIndex(q => q.id === questionId);
  const previous = position > 0 ? shown[position - 1] : null;
  const next = position >= 0 ? shown[position + 1] : null;
  return `<div class="result-question-detail">
    <div class="result-detail-meta"><span class="tag tag-part">Part ${question.part} · ${escape(parts[question.part]?.title)}</span><span class="tag ${status === 'correct' ? 'tag-success' : status === 'wrong' ? 'tag-wrong' : ''}">${resultStatusMark(status)} ${label}</span></div>
    <div class="result-answer-summary"><div class="result-answer-card result-${status}"><span>Bạn chọn</span><strong>${question.selected == null ? 'Bỏ trống' : letter(question.selected)}</strong></div><div class="result-answer-card result-correct"><span>Đáp án đúng</span><strong>${letter(question.correct)}</strong></div></div>
    ${context ? `<div class="result-question-context">${context}</div>` : ''}
    ${question.scan ? `<img class="scan-question result-scan" src="${escape(question.scan)}" alt="Câu ${question.id} trong đề gốc">` : `<h3 class="result-question-prompt" ${question.prompt ? 'lang="en"' : ''}>${escape(question.prompt || parts[question.part]?.vietnamese || 'Nội dung câu hỏi')}</h3>`}
    ${!question.prompt && question.part >= 3 && documentUrl && group?.page ? `<a class="button secondary compact" href="${escape(documentUrl)}#page=${group.page}" target="_blank" rel="noopener">${icon('papers', 16)} Mở trang đề gốc</a>` : ''}
    <div class="result-answer-options">${options.map((option, index) => {
      const selected = question.selected === index, correct = question.correct === index;
      const choiceState = correct ? 'result-correct' : selected ? 'result-wrong' : '';
      const optionText = option === letter(index) ? '' : escape(option);
      return `<div class="result-answer-option ${choiceState}"><b class="result-option-letter">${letter(index)}</b><span lang="en">${optionText}</span>${correct || selected ? `<span class="result-option-label">${icon(correct ? 'check' : 'close', 16)}${correct && selected ? 'Bạn chọn · Đúng' : correct ? 'Đáp án đúng' : 'Bạn chọn'}</span>` : ''}</div>`;
    }).join('')}</div>
    <div class="result-question-navigation"><button class="button secondary compact" data-action="result-question" data-id="${previous?.id ?? ''}" ${previous ? '' : 'disabled'}>${icon('left', 16)} Câu trước</button><button class="button secondary compact" data-action="result-question" data-id="${next?.id ?? ''}" ${next ? '' : 'disabled'}>Câu sau ${icon('arrow', 16)}</button></div>
  </div>`;
}

export function resultScreen(result, onlyMistakes, account) {
  const summary = overview(result);
  const status = result.reason === 'timeout' ? ' · Tự nộp khi hết giờ' : result.reason === 'interrupted' ? ' · Tự nộp do gián đoạn' : result.reason === 'exited' ? ' · Thoát sớm' : '';
  const listeningScore = estimatedSectionScore(result.listening);
  const readingScore = estimatedSectionScore(result.reading);
  const estimate = listeningScore !== null && readingScore !== null
    ? `<section class="panel scaled-score" aria-label="Điểm TOEIC ước tính"><div><span class="eyebrow">Điểm TOEIC ước tính</span><strong>${listeningScore + readingScore}<small>/990</small></strong><p>Tham khảo theo quy đổi tuyến tính, không phải điểm chuẩn hóa chính thức của ETS.</p></div><div class="scaled-components"><div><span>Listening</span><strong>${listeningScore}<small>/495</small></strong></div><div><span>Reading</span><strong>${readingScore}<small>/495</small></strong></div></div></section>` : '';
  return `${header(account, 'history')}<main class="container subpage" data-scene="result">${button('Về danh sách đề thi', 'home', 'secondary compact', 'left')}
    <div class="section-heading result-heading"><div><div class="eyebrow">${icon('target', 18)}Kết quả làm bài</div><h1>${escape(result.title)}</h1><p>${escape(result.candidate)} · <time>${dateFormat.format(result.endedAt)}</time>${status}</p></div>${/^ets-2027-test-(10|[1-9])$/.test(result.examId) ? button('Lời giải PDF', 'view-solutions', 'secondary compact solution-button', 'book', result.id) : ''}</div>
    ${estimate}<div class="result-summary">
      ${scorePanel('total', 'Số câu đúng', summary.correct, summary.total, `${summary.blank} câu bỏ trống`)}
      ${['listening','reading'].map((key) => scorePanel(key, sections[key].name, result[key].correct, result[key].total, `${result[key].answered} câu đã trả lời`)).join('')}
    </div>
    ${resultGrid(result, onlyMistakes)}</main>`;
}
