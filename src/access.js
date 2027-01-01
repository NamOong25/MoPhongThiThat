import { icon } from './icons.js';
import { brand, escape, heroArtwork, identity, titleAccent } from './views.js';

export async function accessRequest(action, fields = {}) {
  let response;
  try {
    response = await fetch('/api/access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...fields, action }),
      keepalive: action === 'finish',
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new Error('Chưa kết nối được máy chủ. Hãy thử lại.');
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload) {
    const error = new Error(payload?.error || 'Chưa kết nối được máy chủ tài khoản.');
    error.status = response.status;
    throw error;
  }
  return payload;
}

function entryLayout(scene, body) {
  return `<main class="access-entry" data-scene="${scene}">
    <div class="entry-content">
      <div class="entry-top">${brand(false)}</div>
      <section class="access-panel">${body}</section>
      <div class="entry-bottom"><button type="button" class="help-link" data-action="guide">${icon('help', 19)}Hướng dẫn làm bài</button></div>
    </div>
    <div class="access-visual" data-spotlight>${heroArtwork()}${scene !== 'waiting' ? `
      <div class="access-poster-title" lang="vi">
        <span>KHÔNG HỌC TOEIC</span>
        <span>THÌ ĐI VỀ</span>
      </div>` : ''}</div>
  </main>`;
}

export function signInScreen(admin, error) {
  return entryLayout(admin ? 'admin-login' : 'login', `
    <div class="eyebrow">${admin ? icon('shield', 21) + 'Quản trị viên' : icon('signal', 22) + 'Listening &amp; Reading'}</div>
    <h1>${admin ? 'Đăng nhập admin' : `Phòng thi ${titleAccent('TOEIC')}`}</h1>
    <p>${admin ? 'Quản lý quyền làm bài và xem kết quả của thí sinh.' : 'Dùng tài khoản đã được cấp để bắt đầu làm bài.'}</p>
    <form id="access-form" class="access-form" data-admin="${admin}">
      <div class="field"><label for="username">Tên đăng nhập</label>
        <div class="input-shell">${icon('user', 21)}<input id="username" name="username" placeholder="Nhập username của bạn" autocomplete="username" required maxlength="30" autocapitalize="none" spellcheck="false"></div>
      </div>
      ${admin ? `<div class="field"><label for="password">Mật khẩu</label>
        <div class="input-shell">${icon('lock', 21)}<input id="password" name="password" type="password" placeholder="Nhập mật khẩu" autocomplete="current-password" required maxlength="128">
          <button type="button" data-action="show-password" class="icon-button" aria-label="Hiện mật khẩu">${icon('eye', 19)}</button>
        </div></div>` : ''}
      <p class="access-message" role="status">${escape(error)}</p>
      <button type="submit" class="button primary"><span>${admin ? 'Đăng nhập' : 'Vào phòng thi'}</span>${icon('arrow', 21)}</button>
    </form>
    <button type="button" class="access-link" data-action="switch-login">${admin ? icon('left', 19) + 'Về đăng nhập thí sinh' : icon('shield', 19) + 'Đăng nhập admin'}</button>`);
}

export function waitingScreen(account, message) {
  return entryLayout('waiting', `<div class="eyebrow">${icon('hourglass', 21)}Quyền làm bài</div>
    <h1>Chờ cấp quyền</h1>
    <p>Tài khoản <strong>${escape(account.username)}</strong> cần được quản trị viên cấp quyền trước khi vào phòng thi.</p>
    <p class="access-message" role="status">${escape(message)}</p>
    <div class="access-actions"><button class="button primary" data-action="refresh-access">${icon('refresh', 18)}Kiểm tra quyền</button><button class="button secondary" data-action="logout">${icon('logout', 18)}Đăng xuất</button></div>`);
}

const date = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' });
const accessLabels = { allowed: 'Được làm bài', pending: 'Chờ duyệt', blocked: 'Đã chặn' };
const resultLabels = { restarted: 'Bài dở', timeout: 'Hết giờ', interrupted: 'Tự nộp khi rời trang', exited: 'Thoát sớm' };

export function adminScreen({ users, selected, history, message }) {
  return `<header class="topbar"><div class="header-inner">${brand(false)}${identity('admin')}</div></header>
    <main class="container subpage admin-page" data-scene="admin">
    <div class="section-heading"><div class="eyebrow">${icon('shield')}Quản trị viên</div><h1>Quản lý người dùng</h1><p>Cấp quyền, xóa tài khoản và xem lịch sử thi.</p></div>
    <section class="admin-summary" aria-label="Thống kê tài khoản">
      <div class="panel admin-metric"><span>${icon('users', 19)}Tổng tài khoản</span><strong>${users.length}</strong></div>
      <div class="panel admin-metric"><span>${icon('check', 19)}Đã cấp quyền</span><strong>${users.filter(user => user.access === 'allowed').length}</strong></div>
      <div class="panel admin-metric"><span>${icon('hourglass', 19)}Chờ duyệt</span><strong>${users.filter(user => user.access === 'pending').length}</strong></div>
    </section>
    <section class="panel admin-panel"><h2>${icon('users', 21)}Quyền làm bài <span class="count">${users.length}</span></h2>
      <form id="allow-form" class="admin-add"><label class="visually-hidden" for="new-user">Username</label>
        <div class="input-shell">${icon('user')}<input id="new-user" name="username" placeholder="Nhập username" required maxlength="30" autocapitalize="none" spellcheck="false"></div>
        <button type="submit" class="button primary">${icon('add', 18)}Thêm và cấp quyền</button></form>
      <p role="status" class="access-message${message?.startsWith('Đã ') ? ' access-success' : ''}">${escape(message)}</p>
      ${users.length ? `<div class="table-scroll user-list"><table><thead><tr><th>Username</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>
        ${users.map(({ username, access }) => `<tr><td><span class="user-label"><span class="avatar" aria-hidden="true">${escape(username[0]?.toUpperCase())}</span><strong>${escape(username)}</strong></span></td><td><span class="tag ${access === 'allowed' ? 'tag-success' : access === 'blocked' ? 'tag-wrong' : 'tag-wait'}">${accessLabels[access]}</span></td>
          <td><div class="access-actions"><button class="button secondary compact" data-action="access-toggle" data-id="${escape(username)}" data-allowed="${access !== 'allowed'}">${access === 'allowed' ? 'Thu hồi quyền' : 'Cấp quyền'}</button>
          <button class="button secondary compact" data-action="access-history" data-id="${escape(username)}" aria-pressed="${selected === username}">${icon('history', 16)}Xem lịch sử</button>
          <button class="button secondary compact delete-user" data-action="access-delete" data-id="${escape(username)}" aria-label="Xóa username ${escape(username)}">${icon('trash', 16)}Xóa</button></div></td></tr>`).join('')}
      </tbody></table></div>` : '<p>Chưa có username nào. Bạn có thể thêm username hoặc chờ người dùng đăng nhập.</p>'}
      <button class="button secondary compact" data-action="refresh-access">${icon('refresh', 16)}Làm mới danh sách</button>
    </section>
    ${selected ? `<section class="panel admin-panel" id="admin-history"><h2>${icon('history')}Lịch sử của ${escape(selected)}</h2>
      ${history.length ? `<div class="table-scroll"><table><thead><tr><th>Đề thi</th><th>Thời điểm lưu</th><th>Listening</th><th>Reading</th><th>Trạng thái</th></tr></thead><tbody>
        ${history.map((result) => `<tr><td><strong>${escape(result.title)}</strong></td><td>${date.format(result.endedAt)}</td><td>${result.listening.correct}/${result.listening.total}</td><td>${result.reading.correct}/${result.reading.total}</td><td>${resultLabels[result.reason] ?? 'Đã nộp'}</td></tr>`).join('')}
      </tbody></table></div>` : '<p>Username này chưa có bài làm đã lưu.</p>'}</section>` : ''}
  </main>`;
}
