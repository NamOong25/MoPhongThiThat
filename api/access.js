import { createHmac, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { accountData } from '../server/account-data.js';
import { loadCatalog } from '../src/exams.js';
import { paperExams } from '../src/paper-exam.js';
import { ets2027Exams } from '../src/ets-2027.js';
import { finishAttempt } from '../src/session.js';

const derive = promisify(scrypt);
const adminName = 'admin';
const cookieName = 'toeic_session';
const day = 86400;
const limit = 16 * 1024;
let catalog;

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function username(value) {
  const name = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!/^[a-z0-9][a-z0-9._-]{1,29}$/.test(name)) {
    throw new RequestError(400, 'Username cần 2–30 ký tự gồm chữ không dấu, số, dấu chấm, gạch dưới hoặc gạch ngang.');
  }
  return name;
}

function userName(value) {
  const name = username(value);
  if (name === adminName) throw new RequestError(400, 'Hãy dùng mục Đăng nhập admin cho tài khoản này.');
  return name;
}

function sign(claims, secret) {
  const data = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return `${data}.${mac(data, secret).toString('base64url')}`;
}

function mac(data, secret) {
  return createHmac('sha256', secret).update(data).digest();
}

function verify(token, type, secret) {
  if (typeof token !== 'string' || !/^[\w-]{1,1500}\.[\w-]{43}$/.test(token)) return null;
  const [data, signature] = token.split('.');
  if (!timingSafeEqual(mac(data, secret), Buffer.from(signature, 'base64url'))) return null;
  try {
    const claims = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    return claims.type === type && claims.expires > Date.now() ? claims : null;
  } catch {
    return null;
  }
}

function setSession(response, value, seconds) {
  const secure = process.env.VERCEL ? '; Secure' : '';
  response.setHeader('Set-Cookie', `${cookieName}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${seconds}${secure}`);
}

async function adminPassword(password) {
  const [salt, expected] = (process.env.TOEIC_ADMIN_PASSWORD_HASH ?? '').split(':');
  if (!/^[\da-f]{32}$/.test(salt ?? '') || !/^[\da-f]{128}$/.test(expected ?? '')) {
    throw new RequestError(503, 'Máy chủ chưa được cấu hình mật khẩu admin.');
  }
  if (typeof password !== 'string' || password.length > 128) return false;
  const actual = await derive(password, Buffer.from(salt, 'hex'), 64);
  return timingSafeEqual(actual, Buffer.from(expected, 'hex'));
}

async function bodyOf(request) {
  if (!request.headers['content-type']?.startsWith('application/json')) throw new RequestError(415, 'Yêu cầu phải dùng JSON.');
  if (Number(request.headers['content-length']) > limit) throw new RequestError(413, 'Yêu cầu quá lớn.');
  const origin = request.headers.origin;
  const protocol = process.env.VERCEL ? 'https' : 'http';
  if (request.headers['sec-fetch-site'] === 'cross-site' || (origin && origin !== `${protocol}://${request.headers.host}`)) {
    throw new RequestError(403, 'Nguồn yêu cầu không hợp lệ.');
  }
  try {
    if (request.body !== undefined) {
      const value = typeof request.body === 'string' ? JSON.parse(request.body) : request.body;
      if (Buffer.byteLength(JSON.stringify(value)) <= limit && value && typeof value === 'object' && !Array.isArray(value)) return value;
      throw new Error('Invalid JSON');
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
      size += chunk.length;
      if (size > limit) throw new RequestError(413, 'Yêu cầu quá lớn.');
      chunks.push(chunk);
    }
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch (error) {
    if (error instanceof RequestError) throw error;
  }
  throw new RequestError(400, 'Dữ liệu yêu cầu không hợp lệ.');
}

function loadExams() {
  catalog ??= loadCatalog(async (path) => {
    const name = decodeURIComponent(path.split('/').at(-1));
    if (!/^[a-z0-9._-]+\.json$/i.test(name)) return { ok: false };
    const text = await readFile(new URL(`../public/exams/${name}`, import.meta.url), 'utf8');
    return { ok: true, json: () => JSON.parse(text) };
  }).then(({ exams }) => exams.concat(paperExams, ets2027Exams)).catch((error) => {
    catalog = undefined;
    throw error;
  });
  return catalog;
}

async function examById(id) {
  const exam = (await loadExams()).find((item) => item.id === id);
  if (!exam) throw new RequestError(404, 'Không tìm thấy đề thi.');
  return exam;
}

const historyKey = (name) => `history:${name}`;
async function history(data, name) {
  const rows = await data.entries(historyKey(name));
  return rows.map(([, value]) => JSON.parse(value)).sort((a, b) => b.endedAt - a.endedAt);
}

export function readSession(request, secret) {
  const token = request.headers.cookie?.split(';').map((item) => item.trim()).find((item) => item.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
  return verify(token, 'session', secret);
}

// Accounts created before this feature use an empty revision. Deleting a username
// permanently invalidates its old signed sessions and attempt tickets.
export async function validUserSession(data, session) {
  if (session?.role !== 'user') return false;
  const [access, revision] = await Promise.all([
    data.get('users', session.username), data.get('revisions', session.username),
  ]);
  return Boolean(access) && (revision ?? '') === (session.revision ?? '');
}

async function dispatch(body, request, response, secret, data) {
  const { action } = body;
  let session = readSession(request, secret);
  const allowed = async (name) => await data.get('users', name) === 'allowed';
  const account = async (claims) => claims ? {
    username: claims.username,
    role: claims.role,
    allowed: claims.role === 'admin' || await allowed(claims.username),
    ...(claims.role === 'user' ? { revision: claims.revision ?? '' } : {}),
  } : null;

  if (session?.role === 'user' && !['login', 'admin-login', 'logout'].includes(action) && !await validUserSession(data, session)) {
    setSession(response, '', 0);
    session = null;
  }
  if (action === 'status') return { account: await account(session) };
  if (action === 'logout') {
    setSession(response, '', 0);
    return { account: null };
  }
  if (action === 'login' || action === 'admin-login') {
    const isAdmin = action === 'admin-login';
    const ip = request.headers['x-vercel-forwarded-for'] || request.socket?.remoteAddress || 'local';
    const bucket = mac(String(ip).slice(0, 100), secret).toString('hex');
    const recent = await data.limit(`login:${action}:${bucket}`, 900);
    if (recent > (isAdmin ? 10 : 30)) throw new RequestError(429, 'Đã thử đăng nhập nhiều lần. Hãy thử lại sau 15 phút.');
    const name = isAdmin ? username(body.username) : userName(body.username);
    if (isAdmin) {
      if (name !== adminName || !await adminPassword(body.password)) throw new RequestError(401, 'Sai tài khoản hoặc mật khẩu admin.');
    } else {
      await data.set('users', name, 'pending', true);
    }
    const seconds = isAdmin ? day / 3 : day * 30;
    const claims = { type: 'session', username: name, role: isAdmin ? 'admin' : 'user', expires: Date.now() + seconds * 1000,
      ...(!isAdmin ? { revision: await data.get('revisions', name) ?? '' } : {}) };
    setSession(response, sign(claims, secret), seconds);
    return { account: await account(claims) };
  }
  if (!session) throw new RequestError(401, 'Bạn cần đăng nhập lại.');
  if (action === 'users' || action === 'set-access' || action === 'user-history' || action === 'delete-user') {
    if (session.role !== 'admin') throw new RequestError(403, 'Mục này dành cho admin.');
    if (action === 'user-history') return { history: await history(data, userName(body.username)) };
    if (action === 'set-access') {
      if (typeof body.allowed !== 'boolean') throw new RequestError(400, 'Quyền làm bài không hợp lệ.');
      await data.set('users', userName(body.username), body.allowed ? 'allowed' : 'blocked');
    }
    if (action === 'delete-user') {
      const name = userName(body.username);
      if (!await data.deleteUser(name, randomUUID())) throw new RequestError(404, 'Username này không còn trong danh sách.');
    }
    const users = (await data.entries('users')).map(([username, access]) => ({ username, access }));
    users.sort((a, b) => a.username.localeCompare(b.username));
    return { users };
  }
  if (session.role !== 'user') throw new RequestError(403, 'Mục này dành cho người làm bài.');
  if (action === 'history') return { history: await history(data, session.username) };
  if (action === 'start') {
    if (!await allowed(session.username)) throw new RequestError(403, 'Admin chưa cấp quyền làm bài cho username này.');
    const exam = await examById(body.examId);
    if (exam.archived) throw new RequestError(404, 'Đề thi này đã ngừng mở lượt mới.');
    const startedAt = Date.now();
    const id = randomUUID();
    const ticket = sign({ type: 'attempt', username: session.username, revision: session.revision ?? '', id, examId: exam.id, startedAt, expires: startedAt + day * 1000 * 30 }, secret);
    return { id, startedAt, ticket };
  }
  if (action === 'finish') {
    const ticket = verify(body.ticket, 'attempt', secret);
    if (!ticket || ticket.username !== session.username || (ticket.revision ?? '') !== (session.revision ?? '')) throw new RequestError(403, 'Phiên làm bài không hợp lệ.');
    const exam = await examById(ticket.examId);
    const answers = {};
    for (const { id, options } of exam.listeningQuestions.concat(exam.readingQuestions)) {
      const value = body.answers?.[id];
      if (Number.isInteger(value) && value >= 0 && value < options.length) answers[id] = value;
    }
    const endedAt = Number.isFinite(body.endedAt) ? Math.min(Date.now(), Math.max(ticket.startedAt, body.endedAt)) : Date.now();
    const reason = ['submitted', 'timeout', 'restarted', 'interrupted', 'exited'].includes(body.reason) ? body.reason : 'submitted';
    const active = { id: ticket.id, examId: exam.id, title: exam.title, candidate: session.username, startedAt: ticket.startedAt, answers };
    const [result] = finishAttempt({ active, history: [] }, exam, endedAt, reason).history;
    result.questions = result.questions.map(({ id, part, correct, selected }) => ({ id, part, correct, selected }));
    if (!await data.saveResult(session.username, session.revision ?? '', ticket.id, JSON.stringify(result))) {
      throw new RequestError(401, 'Tài khoản không còn hợp lệ. Hãy đăng nhập lại.');
    }
    return { saved: true };
  }
  throw new RequestError(400, 'Thao tác không hợp lệ.');
}

export default async function access(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  try {
    if (request.method !== 'POST') throw new RequestError(405, 'Chỉ hỗ trợ POST.');
    const secret = process.env.TOEIC_SESSION_SECRET;
    if (!secret || secret.length < 32) throw new RequestError(503, 'Máy chủ chưa được cấu hình phiên đăng nhập.');
    const body = await bodyOf(request);
    const value = await dispatch(body, request, response, secret, accountData());
    response.statusCode = 200;
    response.end(JSON.stringify(value));
  } catch (error) {
    response.statusCode = error instanceof RequestError ? error.status : 503;
    response.end(JSON.stringify({ error: error instanceof RequestError ? error.message : 'Chưa truy cập được dữ liệu tài khoản. Hãy kiểm tra cấu hình máy chủ hoặc thử lại.' }));
  }
}
