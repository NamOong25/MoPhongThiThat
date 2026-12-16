import { icon } from './icons.js';
import { escape, heroArtwork } from './views.js';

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

export function signInScreen(admin, error) {
  return `<main class="container access-page access-entry" data-scene="${admin ? 'admin-login' : 'login'}"><section class="panel access-panel">
    <span class="brand-icon access-emblem">${icon(admin ? 'lock' : 'logo', 27)}</span>
    <h1>${admin ? 'Đăng nhập admin' : 'Phòng thi TOEIC'}</h1>
    <p>${admin ? 'Quản lý quyền làm bài và lịch sử thi của người dùng.' : 'Nhập username đã được admin cấp quyền để làm bài.'}</p>
    <form id="access-form" class="access-form" data-admin="${admin}">
      <label>Username<input name="username" autocomplete="username" required maxlength="30" autocapitalize="none" spellcheck="false"></label>
      ${admin ? '<label>Mật khẩu<input name="password" type="password" autocomplete="current-password" required maxlength="128"></label>' : ''}
      <p class="access-message" role="status">${escape(error)}</p>
      <button type="submit" class="button primary"><span>${admin ? 'Đăng nhập' : 'Vào phòng thi'}</span>${icon('arrow', 18)}</button>
    </form>
    <button type="button" class="access-link" data-action="switch-login">${admin ? 'Về đăng nhập người dùng' : 'Đăng nhập admin'}</button>
  </section><div class="access-visual" data-spotlight aria-hidden="true">${heroArtwork()}</div></main>`;
}

export function waitingScreen(account, message) {
  return `<main class="container access-page" data-scene="waiting"><section class="panel access-panel">
    <span class="brand-icon access-emblem">${icon('lock', 26)}</span>
    <h1>Chưa được cấp quyền làm bài</h1>
    <p>Username <strong>${escape(account.username)}</strong> cần được admin cho phép.</p>
    <p class="access-message" role="status">${escape(message)}</p>
    <div class="access-actions"><button class="button primary" data-action="refresh-access">Kiểm tra quyền</button><button class="button secondary" data-action="logout">Đăng xuất</button></div>
  </section></main>`;
}

const date = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' });
const accessLabels = { allowed: 'Được làm bài', pending: 'Chờ duyệt', blocked: 'Đã chặn' };
const resultLabels = { restarted: 'Bài dở', timeout: 'Hết giờ', interrupted: 'Tự nộp khi rời trang' };

export function adminScreen({ users, selected, history, message }) {
  return `<main class="container subpage admin-page" data-scene="admin">
    <div class="section-heading admin-heading"><div><h1>Quản trị phòng thi</h1><p>Tài khoản admin</p></div>
      <button class="button secondary" data-action="logout">${icon('logout', 17)}Đăng xuất</button>
    </div>
    <section class="panel admin-panel"><h2>Quyền làm bài</h2>
      <form id="allow-form" class="admin-add"><label>Username<input name="username" required maxlength="30" autocapitalize="none" spellcheck="false"></label><button type="submit" class="button primary">Thêm và cấp quyền</button></form>
      <p role="status" class="access-message">${escape(message)}</p>
      ${users.length ? `<div class="table-scroll"><table><thead><tr><th>Username</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>
        ${users.map(({ username, access }) => `<tr><td><strong>${escape(username)}</strong></td><td><span class="tag ${access === 'allowed' ? 'tag-demo' : ''}">${accessLabels[access]}</span></td>
          <td><div class="access-actions"><button class="button secondary compact" data-action="access-toggle" data-id="${escape(username)}" data-allowed="${access !== 'allowed'}">${access === 'allowed' ? 'Thu hồi quyền' : 'Cấp quyền'}</button>
          <button class="button secondary compact" data-action="access-history" data-id="${escape(username)}" aria-pressed="${selected === username}">Xem lịch sử</button></div></td></tr>`).join('')}
      </tbody></table></div>` : '<p>Chưa có username nào. Bạn có thể thêm username hoặc chờ người dùng đăng nhập.</p>'}
      <button class="button secondary compact" data-action="refresh-access">Làm mới danh sách</button>
    </section>
    ${selected ? `<section class="panel admin-panel" id="admin-history"><h2>Lịch sử của ${escape(selected)}</h2>
      ${history.length ? `<div class="table-scroll"><table><thead><tr><th>Đề thi</th><th>Thời điểm lưu</th><th>Listening</th><th>Reading</th><th>Trạng thái</th></tr></thead><tbody>
        ${history.map((result) => `<tr><td><strong>${escape(result.title)}</strong></td><td>${date.format(result.endedAt)}</td><td>${result.listening.correct}/${result.listening.total}</td><td>${result.reading.correct}/${result.reading.total}</td><td>${resultLabels[result.reason] ?? 'Đã nộp'}</td></tr>`).join('')}
      </tbody></table></div>` : '<p>Username này chưa có bài làm đã lưu.</p>'}</section>` : ''}
  </main>`;
}
